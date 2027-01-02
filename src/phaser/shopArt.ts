/**
 * Placeholder art for the General Store (game/shop.ts), painted in code until real sprites land:
 * the player's character with an accessory and bling, the store's foes, and the card backs.
 * Portraits are painters for paint.ts painted(); a back is a canvas for cardSheet.ts setSheetBack().
 */
import type Phaser from "phaser";
import type { Player } from "../engine/state";
import { portraitFor } from "../game/selectors";
import { type Look, foeByName, lookKey } from "../game/shop";
import { painted, roundRect, vgrad } from "./paint";
import { services } from "./services";

interface Bust {
  sky: [string, string];
  skin: string;
  shirt: string;
  hat: string;
  hair?: string;
  beard?: string;
}

const BUSTS: Record<string, Bust> = {
  "avatar.drifter": { sky: ["#6b4a2e", "#2b1a0c"], skin: "#c9b08a", shirt: "#c9b08a", hat: "#c9b08a" },
  "avatar.prospector": { sky: ["#5b6b7a", "#2a2f38"], skin: "#d9a77c", shirt: "#7a5a2e", hat: "#4a3a2a", beard: "#e8e0d0" },
  "avatar.cowgirl": { sky: ["#8a4a5a", "#3a1a22"], skin: "#e6b994", shirt: "#4a6a8a", hat: "#f2e8d5", hair: "#8a4a1a" },
  "avatar.bandit": { sky: ["#3a3a3a", "#121212"], skin: "#b98a64", shirt: "#2a2a2a", hat: "#1a1a1a" },
  "foe.kid": { sky: ["#b8602a", "#3a1a0a"], skin: "#d9a77c", shirt: "#3a5a8a", hat: "#2a1a0a", hair: "#c9a040" },
  "foe.doc": { sky: ["#2a4a3a", "#0f1f18"], skin: "#e0b48a", shirt: "#f2e8d5", hat: "#1a1a1a", beard: "#5a4030" },
  "foe.rose": { sky: ["#6a2a4a", "#22101a"], skin: "#f0c8a0", shirt: "#4a2a6a", hat: "#8a2c22", hair: "#1a0f0a" },
};

/** A bust in a w x h picture: shoulders, head, hair and beard, and a cowboy hat. */
function paintBust(ctx: CanvasRenderingContext2D, w: number, h: number, b: Bust): void {
  ctx.fillStyle = vgrad(ctx, 0, h, b.sky[0], b.sky[1]);
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const blob = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (b.hair) blob(cx, h * 0.62, w * 0.24, h * 0.22, b.hair);
  blob(cx, h * 1.02, w * 0.42, h * 0.3, b.shirt);
  blob(cx, h * 0.5, w * 0.17, h * 0.17, b.skin);
  if (b.beard) blob(cx, h * 0.6, w * 0.15, h * 0.1, b.beard);
  ctx.fillStyle = b.hat;
  roundRect(ctx, cx - w * 0.16, h * 0.17, w * 0.32, h * 0.18, 3);
  ctx.fill();
  roundRect(ctx, cx - w * 0.34, h * 0.32, w * 0.68, h * 0.06, 2);
  ctx.fill();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

function paintAccessory(ctx: CanvasRenderingContext2D, w: number, h: number, id: string | null): void {
  const cx = w / 2;
  if (id === "acc.bandana") {
    ctx.fillStyle = "#b8323a";
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.2, h * 0.66);
    ctx.lineTo(cx + w * 0.2, h * 0.66);
    ctx.lineTo(cx, h * 0.84);
    ctx.closePath();
    ctx.fill();
  } else if (id === "acc.moustache") {
    ctx.fillStyle = "#3a2414";
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.06, h * 0.56, w * 0.07, h * 0.025, -0.3, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.06, h * 0.56, w * 0.07, h * 0.025, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "acc.eyepatch") {
    ctx.strokeStyle = "#120a04";
    ctx.lineWidth = Math.max(1, w * 0.02);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.17, h * 0.42);
    ctx.lineTo(cx + w * 0.17, h * 0.5);
    ctx.stroke();
    ctx.fillStyle = "#120a04";
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.06, h * 0.47, w * 0.05, h * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintBling(ctx: CanvasRenderingContext2D, w: number, h: number, bling: readonly string[]): void {
  if (bling.includes("bling.chain")) {
    ctx.strokeStyle = "#e8b54a";
    ctx.lineWidth = Math.max(1, w * 0.025);
    ctx.beginPath();
    ctx.arc(w * 0.66, h * 0.8, w * 0.1, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  if (bling.includes("bling.star")) star(ctx, w * 0.34, h * 0.86, w * 0.08, "#e8b54a");
  if (bling.includes("bling.spurs")) {
    for (const x of [w * 0.12, w * 0.88]) {
      star(ctx, x, h * 0.9, w * 0.065, "#d8dce0");
      ctx.fillStyle = "#6a6e72";
      ctx.beginPath();
      ctx.arc(x, h * 0.9, w * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The player's character with what they wear, as a painter for a w x h portrait. */
export function paintLook(look: Look): (ctx: CanvasRenderingContext2D, w: number, h: number) => void {
  return (ctx, w, h) => {
    paintBust(ctx, w, h, BUSTS[look.avatar] ?? BUSTS["avatar.drifter"]);
    paintAccessory(ctx, w, h, look.accessory);
    paintBling(ctx, w, h, look.bling);
  };
}

/** A store foe's portrait. */
export const paintFoe = (id: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => paintBust(ctx, w, h, BUSTS[id] ?? BUSTS["avatar.drifter"]);

/**
 * Wrap a portrait painter so the picture sits inset like the framed sprites' pictures, rounded and
 * clipped, in an fw x fh frame.
 */
export function inset(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  return (ctx: CanvasRenderingContext2D, fw: number, fh: number): void => {
    const w = Math.round(fw * 0.84);
    const h = Math.round(fh * 0.8);
    ctx.save();
    ctx.translate(Math.round((fw - w) / 2), Math.round((fh - h) / 2));
    roundRect(ctx, 0, 0, w, h, 3);
    ctx.clip();
    draw(ctx, w, h);
    ctx.restore();
  };
}

/** Which portrait a seat shows, as a cache key: the player's look, a store foe, or a regular's sprite. */
export function portraitKeyOf(p: Player): string | null {
  if (p.kind === "human") return `you:${lookKey(services().shop.look)}`;
  const foe = foeByName(p.name);
  return foe ? `foe:${foe.id}` : portraitFor(p);
}

/** The portrait for a seat, centred on (cx, cy) at w x h: painted for the player and store foes, else the sprite. */
export function portraitImage(scene: Phaser.Scene, p: Player, cx: number, cy: number, w: number, h: number): Phaser.GameObjects.Image | null {
  if (p.kind === "human") {
    const look = services().shop.look;
    return painted(scene, `portrait-you-${lookKey(look)}`, 0, 0, w, h, inset(paintLook(look))).setOrigin(0.5).setPosition(cx, cy);
  }
  const foe = foeByName(p.name);
  if (foe) return painted(scene, `portrait-${foe.id}`, 0, 0, w, h, inset(paintFoe(foe.id))).setOrigin(0.5).setPosition(cx, cy);
  const key = portraitFor(p);
  return key ? scene.add.image(cx, cy, key).setOrigin(0.5).setDisplaySize(w, h) : null;
}

/* ---------------- card backs ---------------- */

interface BackStyle {
  field: string;
  lattice: string;
  accent: string;
}

const BACKS: Record<string, BackStyle> = {
  "deck.midnight": { field: "#1c2a5a", lattice: "#121c40", accent: "#c9d2f0" },
  "deck.cactus": { field: "#2f6b3c", lattice: "#22502c", accent: "#e8d9a0" },
  "deck.goldrush": { field: "#3a2414", lattice: "#2a180c", accent: "#e8b54a" },
};

/**
 * A store deck's back: 96 x 128 art px on a cream card, a latticed field in two frames and a diamond
 * medallion, enlarged 3x like the back's file. Null for the classic deck (the file's own back).
 */
export function deckBack(id: string): HTMLCanvasElement | null {
  const s = BACKS[id];
  if (!s) return null;
  const W = 96;
  const H = 128;
  const art = document.createElement("canvas");
  art.width = W;
  art.height = H;
  const c = art.getContext("2d")!;
  const px = (x: number, y: number, w = 1, h = 1) => c.fillRect(x, y, w, h);
  c.fillStyle = "#f6ecd2";
  px(1, 0, W - 2, H);
  px(0, 1, W, H - 2);
  const m = 6;
  c.fillStyle = s.field;
  px(m, m, W - 2 * m, H - 2 * m);
  for (let y = m + 4; y < H - m - 4; y++) {
    for (let x = m + 4; x < W - m - 4; x++) {
      const a = (x + y) % 10;
      const b = (x - y + 1000) % 10;
      if (a === 0 && b === 0) c.fillStyle = s.accent;
      else if (a === 0 || b === 0) c.fillStyle = s.lattice;
      else continue;
      px(x, y);
    }
  }
  c.fillStyle = s.accent;
  for (const i of [1, 3]) {
    px(m + i, m + i, W - 2 * (m + i), 1);
    px(m + i, H - m - i - 1, W - 2 * (m + i), 1);
    px(m + i, m + i, 1, H - 2 * (m + i));
    px(W - m - i - 1, m + i, 1, H - 2 * (m + i));
  }
  const cx = W / 2;
  const cy = H / 2;
  const R = 18;
  for (let y = cy - R; y < cy + R; y++) {
    for (let x = cx - R; x < cx + R; x++) {
      const d = R - (Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy));
      if (d < 0) continue;
      c.fillStyle = d < 2 || (d >= 4 && d < 5) ? s.accent : s.field;
      px(x, y);
    }
  }
  const out = document.createElement("canvas");
  out.width = W * 3;
  out.height = H * 3;
  const o = out.getContext("2d")!;
  o.imageSmoothingEnabled = false;
  o.drawImage(art, 0, 0, W * 3, H * 3);
  return out;
}
