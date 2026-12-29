/**
 * The controls: Button, IconButton, Switch, Slider, Picker and Segmented. Every one is at least TAP (60
 * logical px) to hit, whatever its drawing, so the 44-px floor holds at k = 0.75. A tap is a
 * pointerup on the control that has not travelled — a finger that scrolls a sheet never presses
 * what it started on.
 */
import Phaser from "phaser";
import { dropShadow, insetStroke, painted, roundRect, text, vgrad } from "./paint";
import { C, CSS, FS_BODY, FS_EM, TAP } from "./theme";
import { EASE, MOTION } from "../game/timing";
import { type FxHandle, pop, press, pulse, shake } from "./fx";
import { ms } from "./motion";
import { markDirty } from "./onDemand";
import { zoomOf } from "./viewport";

/** How far (logical px) a pointer may travel and still be a tap. */
export const TAP_SLOP = 10;

const travelled = (p: Phaser.Input.Pointer): number => p.getDistance() / zoomOf();

/** A tap target: a zone that calls `onTap` on a press-and-release that did not travel. */
function tapZone(scene: Phaser.Scene, w: number, h: number, onTap: (p: Phaser.Input.Pointer) => void, onPress?: (down: boolean) => void): Phaser.GameObjects.Zone {
  const z = scene.add.zone(0, 0, w, h).setOrigin(0, 0).setInteractive();
  let down = false;
  z.on("pointerdown", () => {
    down = true;
    onPress?.(true);
  });
  z.on("pointerout", () => {
    if (down) onPress?.(false);
    down = false;
  });
  z.on("pointerup", (p: Phaser.Input.Pointer) => {
    const was = down;
    down = false;
    onPress?.(false);
    if (was && travelled(p) < TAP_SLOP) onTap(p);
  });
  return z;
}

export type ButtonKind = "normal" | "primary" | "ghost" | "ghostDark";
/** What a button is drawn as: its kind, or `disabled` for a filled kind that is switched off. */
type FaceKind = ButtonKind | "disabled";

const FACE: Record<FaceKind, { top: string; bottom: string; base: string | null; text: string; ring: string | null; bold: boolean }> = {
  normal: { top: CSS.oakLight, bottom: CSS.oak, base: "#1a0f07", text: CSS.bone, ring: null, bold: false },
  primary: { top: "#f0b457", bottom: "#c97f22", base: "#6b3f12", text: "#231204", ring: null, bold: true },
  // switched off: flat, dark and colourless, so it never reads as the thing to press (F3)
  disabled: { top: "#33241a", bottom: "#2a1d13", base: "#150c06", text: "#8c7b63", ring: null, bold: false },
  ghost: { top: "", bottom: "", base: null, text: CSS.bone, ring: "rgba(201, 176, 138, 0.35)", bold: false },
  ghostDark: { top: "", bottom: "", base: null, text: CSS.paperInk, ring: "rgba(42, 26, 15, 0.35)", bold: false },
};

/** One button face, up or pressed: radius 4, a 3-px base under it, a 1-px highlight. */
function buttonPainter(kind: FaceKind, pressed: boolean) {
  const f = FACE[kind];
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (f.ring) {
      insetStroke(ctx, w, h, 4, 2, f.ring);
      return;
    }
    const y = pressed ? 3 : 0;
    if (!pressed && f.base) {
      ctx.fillStyle = f.base;
      roundRect(ctx, 0, 3, w, h, 4);
      ctx.fill();
    }
    ctx.fillStyle = vgrad(ctx, y, y + h, f.top, f.bottom);
    roundRect(ctx, 0, y, w, h, 4);
    ctx.fill();
    if (kind === "disabled") return; // no highlight: nothing to catch the light
    ctx.fillStyle = kind === "primary" ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.12)";
    ctx.fillRect(3, y + 1, w - 6, 1);
  };
}

export interface ButtonOpts {
  kind?: ButtonKind;
  size?: number;
  font?: string;
  onClick: () => void;
  /** A tap while disabled: the button shakes "no" and this runs (e.g. skip an animation). */
  onDisabledTap?: () => void;
  /** Other kinds setKind() will switch to: painted up front so a switch never rasterises mid-game. */
  alsoKinds?: readonly ButtonKind[];
}

export class Button extends Phaser.GameObjects.Container {
  readonly w: number;
  readonly h: number;
  #up: Phaser.GameObjects.Image;
  #down: Phaser.GameObjects.Image;
  #label: Phaser.GameObjects.Text;
  /** The drawing, centred on the button so the press squish shrinks it about its middle; the hit zone stays put. */
  #face: Phaser.GameObjects.Container;
  #enabled = true;
  #kind: ButtonKind;
  /** What the face is drawn as right now. */
  #shown: FaceKind;
  #zone: Phaser.GameObjects.Zone;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, o: ButtonOpts) {
    super(scene, x, y);
    this.w = w;
    this.h = Math.max(TAP, h);
    this.#kind = o.kind ?? "normal";
    this.#shown = this.#kind;
    const cx = w / 2;
    const cy = this.h / 2;
    [this.#up, this.#down] = this.#paintFace(this.#kind);
    const bh = this.#bh(this.#kind);
    this.#label = text(scene, 0, bh / 2 - cy, label, { size: o.size ?? FS_EM, color: FACE[this.#kind].text, bold: FACE[this.#kind].bold, font: o.font, align: "center", wrap: w - 12 }).setOrigin(0.5, 0.5);
    this.#zone = tapZone(
      scene,
      w,
      this.h,
      () => {
        if (this.#enabled) o.onClick();
        else {
          shake(scene, this.#face);
          o.onDisabledTap?.();
        }
      },
      (down) => this.#press(down && this.#enabled),
    );
    this.#face = scene.add.container(cx, cy, [this.#up, this.#down, this.#label]);
    this.add([this.#face, this.#zone]);
    scene.add.existing(this);
    // paint the faces a later setKind / setEnabled can show, now rather than mid-game
    const later = new Set<FaceKind>([...(o.alsoKinds ?? []), ...(FACE[this.#kind].base ? ["disabled" as const] : [])]);
    later.delete(this.#kind);
    for (const k of later) for (const img of this.#paintFace(k)) img.destroy();
  }

  /** The face's height: a filled kind stands on a 3-px base. */
  #bh(k: FaceKind): number {
    return this.h - (FACE[k].base ? 3 : 0);
  }

  /** The up and pressed images of kind `k`, centred like the face (painted() caches the textures). */
  #paintFace(k: FaceKind): [Phaser.GameObjects.Image, Phaser.GameObjects.Image] {
    const cx = this.w / 2;
    const cy = this.h / 2;
    const bh = this.#bh(k);
    const up = painted(this.scene, `btn-${k}-up`, -cx, -cy, this.w, bh, buttonPainter(k, false), 3);
    const down = painted(this.scene, `btn-${k}-down`, -cx, -cy, this.w, bh, buttonPainter(k, true), 3).setVisible(false);
    return [up, down];
  }

  /** Show the face for the current kind and enabled state. Ghost kinds have no disabled face: they fade. */
  #restyle(): void {
    const filled = FACE[this.#kind].base !== null;
    const want: FaceKind = this.#enabled || !filled ? this.#kind : "disabled";
    this.setAlpha(this.#enabled || filled ? 1 : 0.5);
    if (want === this.#shown) return;
    this.#shown = want;
    this.#up.destroy();
    this.#down.destroy();
    [this.#up, this.#down] = this.#paintFace(want);
    this.#face.addAt([this.#up, this.#down], 0);
    const f = FACE[want];
    this.#label.setStyle({ color: f.text, fontStyle: f.bold ? "bold" : "normal" }); // one re-raster for both
    this.#press(false);
    markDirty();
  }

  #press(down: boolean): void {
    const was = this.#down.visible;
    this.#up.setVisible(!down);
    this.#down.setVisible(down);
    this.#label.setY(this.#bh(this.#shown) / 2 - this.h / 2 + (down ? 3 : 0));
    if (down !== was) press(this.scene, this.#face, down);
  }

  setEnabled(on: boolean): this {
    if (on === this.#enabled) return this;
    this.#enabled = on;
    this.#restyle();
    return this;
  }

  /** Switch between filled kinds (normal ↔ primary): which action is being asked for (selectors.primaryAction). */
  setKind(kind: ButtonKind): this {
    if (kind === this.#kind) return this;
    this.#kind = kind;
    this.#restyle();
    return this;
  }

  get kind(): ButtonKind {
    return this.#kind;
  }

  /** A one-shot "this one": the face grows a little and back (a turn arriving, an idle reminder). */
  nudge(): void {
    pop(this.scene, this.#face, 1.08, MOTION.emphasis);
  }

  /** A slow breathing loop, an idle "start here" (the title's Deal me in); skip() the handle to stop it. */
  breathe(): FxHandle {
    return pulse(this.scene, this.#face, 1.05);
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  setLabel(s: string): this {
    this.#label.setText(s);
    markDirty(); // may come from a promise (the clipboard), outside any input or store change
    return this;
  }
}

/** A glyph on a TAP square, no face (the menu button). */
export class IconButton extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x: number, y: number, glyph: string, onClick: () => void, size = 26) {
    super(scene, x, y);
    const g = scene.add.graphics();
    // the ☰ drawn as three bars, so it never depends on a font having the glyph
    if (glyph === "menu") {
      g.fillStyle(C.dust, 1);
      for (let i = 0; i < 3; i++) g.fillRoundedRect(TAP / 2 - 11, TAP / 2 - 8 + i * 7, 22, 3, 1);
      this.add(g);
    } else if (glyph === "close") {
      // the ✕ as two strokes, for the same reason
      g.lineStyle(3, C.dust, 1);
      g.lineBetween(TAP / 2 - 8, TAP / 2 - 8, TAP / 2 + 8, TAP / 2 + 8);
      g.lineBetween(TAP / 2 + 8, TAP / 2 - 8, TAP / 2 - 8, TAP / 2 + 8);
      this.add(g);
    } else this.add(text(scene, TAP / 2, TAP / 2, glyph, { size, color: CSS.dust }).setOrigin(0.5));
    this.add(tapZone(scene, TAP, TAP, onClick, (down) => this.setAlpha(down ? 0.6 : 1)));
    scene.add.existing(this);
  }
}

/** The settings switch: a 60x34 track and a 26-px knob drawn inside a 72 x TAP box. */
export class Switch extends Phaser.GameObjects.Container {
  static readonly W = 72;
  #on: boolean;
  #g: Phaser.GameObjects.Graphics;
  #knob: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number, on: boolean, onChange: (v: boolean) => void) {
    super(scene, x, y);
    this.#on = on;
    this.#g = scene.add.graphics();
    this.#knob = scene.add.circle(0, TAP / 2, 13, C.dust);
    this.add([this.#g, this.#knob, tapZone(scene, Switch.W, TAP, () => onChange(!this.#on))]);
    this.#draw(false);
    scene.add.existing(this);
  }

  #draw(animate: boolean): void {
    const g = this.#g;
    g.clear();
    g.fillStyle(this.#on ? 0x4a2e19 : 0x1a0f07, 1);
    g.fillRoundedRect(6, TAP / 2 - 17, 60, 34, 17);
    g.lineStyle(1, this.#on ? C.amber : C.oakLight, 1);
    g.strokeRoundedRect(6.5, TAP / 2 - 16.5, 59, 33, 16.5);
    const x = this.#on ? 49 : 23;
    this.#knob.setFillStyle(this.#on ? C.amber : C.dust);
    if (animate && ms(MOTION.knob)) this.scene.tweens.add({ targets: this.#knob, x, duration: ms(MOTION.knob), ease: EASE.fadeIn });
    else this.#knob.setX(x);
  }

  set(on: boolean): void {
    if (on === this.#on) return;
    this.#on = on;
    this.#draw(true);
  }
}

/** A 0-1 slider: an 8-px track and a 30-px knob in a w x TAP box; grab it anywhere along the row. */
export class Slider extends Phaser.GameObjects.Container {
  #value: number;
  #knob: Phaser.GameObjects.Arc;
  #fill: Phaser.GameObjects.Rectangle;
  readonly #w: number;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, value: number, onChange: (v: number) => void, step = 0.05) {
    super(scene, x, y);
    this.#w = w;
    this.#value = value;
    const r = 15;
    const track = scene.add.rectangle(r, TAP / 2 - 4, w - 2 * r, 8, 0x1a0f07).setOrigin(0, 0).setStrokeStyle(1, C.oakLight);
    this.#fill = scene.add.rectangle(r, TAP / 2 - 4, 0, 8, C.amber, 0.55).setOrigin(0, 0);
    this.#knob = scene.add.circle(r, TAP / 2, r, C.amber);
    const zone = scene.add.zone(0, 0, w, TAP).setOrigin(0, 0).setInteractive();
    this.add([track, this.#fill, this.#knob, zone]);
    let dragging = false;
    const at = (p: Phaser.Input.Pointer): void => {
      const left = this.getWorldTransformMatrix().tx;
      const raw = (p.worldX - left - r) / (this.#w - 2 * r);
      const v = Math.round(Math.min(1, Math.max(0, raw)) / step) * step;
      const nv = Math.round(v * 100) / 100;
      if (nv !== this.#value) {
        this.#value = nv;
        this.#place();
        onChange(nv);
      }
    };
    zone.on("pointerdown", (p: Phaser.Input.Pointer) => {
      dragging = true;
      scene.data.set("capture", true);
      at(p);
    });
    const move = (p: Phaser.Input.Pointer): void => {
      if (dragging) at(p);
    };
    const up = (): void => {
      dragging = false;
      scene.data.set("capture", false);
    };
    scene.input.on("pointermove", move);
    scene.input.on("pointerup", up);
    this.once("destroy", () => {
      scene.input.off("pointermove", move);
      scene.input.off("pointerup", up);
    });
    this.#place();
    scene.add.existing(this);
  }

  #place(): void {
    const r = 15;
    const x = r + this.#value * (this.#w - 2 * r);
    this.#knob.setX(x);
    this.#fill.width = x - r;
  }
}

/** One of a few values: ‹ label › in a dark box; the left third steps back, the rest steps on. */
/**
 * A value stepped through with the chevrons. A `locked` option is still shown (with a lock), but
 * landing on it calls `onLocked` instead of `onChange`: the value does not change.
 */
export class Picker<T> extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    options: readonly { value: T; label: string }[],
    value: T,
    onChange: (v: T) => void,
  ) {
    super(scene, x, y);
    let i = Math.max(0, options.findIndex((o) => o.value === value));
    const box = painted(scene, "picker", 0, 0, w, TAP, (ctx, bw, bh) => {
      ctx.fillStyle = "#1a0f07";
      roundRect(ctx, 0.5, 0.5, bw - 1, bh - 1, 6);
      ctx.fill();
      ctx.strokeStyle = CSS.oakLight;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    const label = text(scene, w / 2, TAP / 2, options[i].label, { size: FS_EM, align: "center" }).setOrigin(0.5);
    const chevrons = scene.add.graphics();
    chevrons.lineStyle(2.5, C.dust, 1);
    chevrons.strokePoints([new Phaser.Math.Vector2(22, TAP / 2 - 7), new Phaser.Math.Vector2(15, TAP / 2), new Phaser.Math.Vector2(22, TAP / 2 + 7)]);
    chevrons.strokePoints([new Phaser.Math.Vector2(w - 22, TAP / 2 - 7), new Phaser.Math.Vector2(w - 15, TAP / 2), new Phaser.Math.Vector2(w - 22, TAP / 2 + 7)]);
    const step = (d: number) => {
      i = (i + d + options.length) % options.length;
      label.setText(options[i].label);
      onChange(options[i].value);
    };
    const back = tapZone(scene, Math.floor(w / 3), TAP, () => step(-1));
    const fwd = tapZone(scene, w - Math.floor(w / 3), TAP, () => step(1));
    fwd.setX(Math.floor(w / 3));
    this.add([box, label, chevrons, back, fwd]);
    scene.add.existing(this);
  }
}

/**
 * Every option side by side, the chosen one lit; a tap picks. A locked option wears a padlock and
 * never becomes the choice: tapping it calls `onLocked` and what was chosen stays chosen.
 */
export class Segmented<T> extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    options: readonly { value: T; label: string; locked?: boolean }[],
    value: T,
    onChange: (v: T) => void,
    onLocked?: (v: T) => void,
  ) {
    super(scene, x, y);
    const h = TAP - 8;
    const sw = Math.floor(w / options.length);
    this.add(
      painted(scene, "segments", 0, 4, w, h, (ctx, bw, bh) => {
        ctx.fillStyle = "#1a0f07";
        roundRect(ctx, 0.5, 0.5, bw - 1, bh - 1, 6);
        ctx.fill();
        ctx.strokeStyle = CSS.oakLight;
        ctx.lineWidth = 1;
        ctx.stroke();
      }),
    );
    const lit = painted(scene, "segment-on", 0, 8, sw - 8, h - 8, (ctx, bw, bh) => {
      ctx.fillStyle = vgrad(ctx, 0, bh, "#f0b457", "#c97f22");
      roundRect(ctx, 0, 0, bw, bh, 4);
      ctx.fill();
    });
    this.add(lit);
    const labels = options.map((o, i) => text(scene, i * sw + sw / 2, TAP / 2, o.locked ? `${o.label} 🔒` : o.label, { size: FS_BODY, align: "center" }).setOrigin(0.5));
    this.add(labels);
    const show = (i: number) => {
      lit.setX(i * sw + 4);
      labels.forEach((l, j) => l.setColor(j === i ? "#231204" : options[j].locked ? CSS.dust : CSS.bone));
    };
    let chosen = Math.max(0, options.findIndex((o) => o.value === value));
    show(chosen);
    options.forEach((o, i) => {
      const z = tapZone(scene, sw, TAP, () => {
        if (o.locked) return onLocked?.(o.value);
        if (i === chosen) return;
        chosen = i;
        show(i);
        onChange(o.value);
      });
      this.add(z.setX(i * sw));
    });
    scene.add.existing(this);
  }
}

/** A full-canvas zone that swallows taps, under an overlay's content. */
export function blocker(scene: Phaser.Scene, w: number, h: number): Phaser.GameObjects.Zone {
  return scene.add.zone(0, 0, w, h).setOrigin(0, 0).setInteractive();
}

/** The dark cover the sheets and the poster sit in. */
export function cover(scene: Phaser.Scene, w: number, h: number): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(0, 0, w, h, 0x0c0703, 0.82).setOrigin(0, 0);
}

/** A sheet's wooden panel. */
export function sheetPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Image {
  return painted(
    scene,
    "sheet",
    x,
    y,
    w,
    h,
    (ctx, pw, ph) => {
      dropShadow(ctx, pw, ph, 8, 18, 40, "rgba(0,0,0,0.6)");
      ctx.fillStyle = vgrad(ctx, 0, ph, "#3a2412", "#251506");
      roundRect(ctx, 0, 0, pw, ph, 8);
      ctx.fill();
      insetStroke(ctx, pw, ph, 8, 3, CSS.black);
    },
    40,
  );
}
