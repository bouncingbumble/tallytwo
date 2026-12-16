/**
 * Drift's table: plain DOM over the sky. Three opponents across the top, the trick in the middle,
 * your hand along the bottom. It draws from the GameStore's view and plays through it; the rules
 * live in the engine and selectors.ts, never here. WEB bucket.
 *
 * Gestures (all on one pointer):
 *   tap a card           select / deselect it
 *   swipe along the hand paint a run of cards selected (or unselected, from a selected card)
 *   flick up             play the selection (or the card under your finger when nothing is picked)
 *   drag right to left   pass, anywhere above the hand
 */
import { RANKS, SUITS, type Card, rank, suitFace } from "../engine/cards";
import { describe } from "../engine/combos";
import { DEFAULT_RULES, type TableStyle } from "../engine/rules";
import type { GameState } from "../engine/state";
import { seedFor } from "../game/daily";
import { HUMAN, humanTurn, matchOver, matchWinner, roundDeltas, scoreRows } from "../game/selectors";
import type { GameStore, GameView } from "../game/store";
import { needThreeD } from "../engine/state";
import type { DriftAudio } from "./audio";
import { type Haptic, haptic, setHaptics } from "./haptics";
import { type Prefs, savePrefs } from "./prefs";
import { type Palette, PALETTES, type Sky, paletteFor } from "./sky";

/** The three opponents, by seat, as Drift names them. */
const NAMES = ["You", "Wren", "Ash", "Juno"];
const HUES = ["#ffffff", "#f2a679", "#8fd0c4", "#c9a8f0"];

/** Motion, ms. */
const FLY_MS = 520;
const DEAL_STAGGER_MS = 34;
/** Between the selected cards' row and the hand, px. */
const STAGE_GAP = 18;
const CLEAR_MS = 640;

/** Gesture thresholds, CSS px and px/ms. */
const MOVE_SLOP = 9;
const FLICK_DIST = 64;
const FLICK_SPEED = 0.55;
const PASS_FRACTION = 0.3;
const PASS_SPEED = 0.7;

const isRed = (face: number): boolean => face === 0 || face === 2;

function cardEl(v: Card, table: TableStyle): HTMLDivElement {
  const el = document.createElement("div");
  const face = suitFace(v, table);
  el.className = "card" + (isRed(face) ? " red" : "");
  const r = RANKS[rank(v)];
  const s = SUITS[face];
  el.innerHTML = `<span class="idx"><b>${r}</b><i>${s}</i></span><span class="pip">${s}</span>`;
  el.dataset.card = String(v);
  return el;
}

interface Geo {
  W: number;
  H: number;
  left: number;
  top: number;
  bottom: number;
  cw: number;
  ch: number;
  handY: number;
  /** The selected cards' row, relative to the hand's top. */
  stageY: number;
  tw: number;
  th: number;
  trickY: number;
  seatY: number;
  seatX: number[];
  statusY: number;
}

let probe: HTMLDivElement | null = null;
/** env(safe-area-inset-top / -bottom) in px, read through a probe element. */
function safeArea(): [number, number] {
  if (!probe) {
    probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0];
}

function geometry(): Geo {
  const vw = innerWidth;
  const H = innerHeight;
  const W = Math.min(vw, 480);
  const left = (vw - W) / 2;
  const [top, bottom] = safeArea();
  const cw = Math.round(Math.min(92, Math.max(66, W * 0.206)));
  const ch = Math.round(cw * 1.4);
  const handY = H - Math.max(bottom, 12) - 22 - ch;
  const stageY = -(ch + STAGE_GAP);
  const tw = Math.round(Math.min(88, W * 0.2));
  const th = Math.round(tw * 1.4);
  const seatY = top + 64;
  const trickY = Math.round(H * 0.4 - th / 2);
  // the status line sits between the trick and the selected cards' row
  const statusY = Math.round(Math.min(Math.max(trickY + th + 20, H * 0.56), handY + stageY - 58));
  return { W, H, left, top, bottom, cw, ch, handY, stageY, tw, th, trickY, seatY, seatX: [W / 2, W * 0.18, W / 2, W * 0.82], statusY };
}

/** The selected cards, centred above the hand: left edge x for each of n. */
function stageXs(g: Geo, n: number): number[] {
  if (n === 0) return [];
  const step = n > 1 ? Math.min(g.cw * 0.66, (g.W - 28 - g.cw) / (n - 1)) : 0;
  const total = step * (n - 1) + g.cw;
  const x0 = (g.W - total) / 2;
  return Array.from({ length: n }, (_, i) => Math.round(x0 + i * step));
}

/** Hand card positions, left edge x for each of n cards. */
function handXs(g: Geo, n: number): number[] {
  if (n === 0) return [];
  const pad = 14;
  const room = g.W - pad * 2 - g.cw;
  const step = n > 1 ? Math.min(g.cw * 0.78, room / (n - 1)) : 0;
  const total = step * (n - 1) + g.cw;
  const x0 = (g.W - total) / 2;
  return Array.from({ length: n }, (_, i) => Math.round(x0 + i * step));
}

function trickXs(g: Geo, n: number): number[] {
  const step = Math.min(g.tw * 0.72, (g.W - 40 - g.tw) / Math.max(1, n - 1));
  const total = step * (n - 1) + g.tw;
  const x0 = (g.W - total) / 2;
  return Array.from({ length: n }, (_, i) => Math.round(x0 + i * step));
}

const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

interface TrickShown {
  at: number;
  seat: number;
  els: HTMLDivElement[];
}

/** The hand along the bottom, or the row of selected cards above it. */
type Zone = "hand" | "stage";

/** A row held still under the finger while a swipe paints it. */
interface Frozen {
  zone: Zone;
  row: Card[];
  xs: number[];
}

type Gesture =
  | { kind: "none" }
  | { kind: "hand"; zone: Zone; row: Card[]; xs: number[]; id: number; x0: number; y0: number; i0: number; mode: "?" | "paint" | "flick"; base: Card[]; last: number; pts: [number, number, number][] }
  | { kind: "table"; id: number; x0: number; y0: number; armed: boolean; pts: [number, number, number][] };

export interface TableDeps {
  root: HTMLElement;
  store: GameStore;
  audio: DriftAudio;
  sky: Sky;
  prefs: Prefs;
}

export class Table {
  readonly #root: HTMLElement;
  readonly #store: GameStore;
  readonly #audio: DriftAudio;
  readonly #sky: Sky;
  readonly #prefs: Prefs;

  #stage: HTMLDivElement;
  #seats: HTMLDivElement[] = [];
  #handLayer: HTMLDivElement;
  #trickLayer: HTMLDivElement;
  #status: HTMLDivElement;
  #hint: HTMLDivElement;
  #passRibbon: HTMLDivElement;
  #topbar: HTMLDivElement;
  #overlay: HTMLDivElement;
  #menu: HTMLDivElement;

  #hand = new Map<Card, HTMLDivElement>();
  #trick: TrickShown[] = [];
  #dealId = -1;
  #trickStart = -1;
  #lastView: GameView | null = null;
  #gesture: Gesture = { kind: "none" };
  #flickDy = 0;
  #frozen: Frozen | null = null;
  #queued = false;
  #geo: Geo = geometry();
  #overlayKey = "";
  #menuOpen = false;

  constructor({ root, store, audio, sky, prefs }: TableDeps) {
    this.#root = root;
    this.#store = store;
    this.#audio = audio;
    this.#sky = sky;
    this.#prefs = prefs;

    this.#stage = document.createElement("div");
    this.#stage.className = "stage";
    this.#topbar = document.createElement("div");
    this.#topbar.className = "topbar";
    this.#topbar.innerHTML = `<div class="round"></div><button class="menu-btn" aria-label="Menu"><span></span><span></span></button>`;
    this.#trickLayer = document.createElement("div");
    this.#trickLayer.className = "trick";
    this.#handLayer = document.createElement("div");
    this.#handLayer.className = "hand";
    this.#status = document.createElement("div");
    this.#status.className = "status";
    this.#hint = document.createElement("div");
    this.#hint.className = "hint";
    this.#passRibbon = document.createElement("div");
    this.#passRibbon.className = "pass-ribbon";
    this.#passRibbon.innerHTML = `<span class="arrow">←</span><span>pass</span>`;
    for (let s = 1; s <= 3; s++) {
      const el = document.createElement("div");
      el.className = "seat";
      el.style.setProperty("--hue", HUES[s]);
      el.innerHTML = `<div class="dot"><span class="count"></span></div><div class="name">${NAMES[s]}</div><div class="said"></div>`;
      this.#seats[s] = el;
    }
    this.#overlay = document.createElement("div");
    this.#overlay.className = "overlay hidden";
    this.#menu = document.createElement("div");
    this.#menu.className = "overlay menu hidden";
    this.#stage.append(this.#topbar, ...this.#seats.slice(1), this.#trickLayer, this.#status, this.#hint, this.#passRibbon, this.#handLayer);
    this.#root.append(this.#stage, this.#overlay, this.#menu);

    this.#topbar.querySelector(".menu-btn")!.addEventListener("click", () => {
      haptic("tick");
      this.#openMenu();
    });
    this.#stage.addEventListener("pointerdown", (e) => this.#down(e));
    this.#stage.addEventListener("pointermove", (e) => this.#move(e));
    this.#stage.addEventListener("pointerup", (e) => this.#up(e));
    this.#stage.addEventListener("pointercancel", () => this.#cancel());
    window.addEventListener("resize", () => {
      this.#geo = geometry();
      this.#layoutStatic();
      this.#renderHand(this.#store.view, false);
      this.#relayoutTrick();
    });
    store.subscribe(() => this.#schedule());
    this.#layoutStatic();
    this.#schedule();
  }

  /* ---------------- rendering ---------------- */

  #schedule(): void {
    if (this.#queued) return;
    this.#queued = true;
    requestAnimationFrame(() => {
      this.#queued = false;
      this.#render();
    });
  }

  #layoutStatic(): void {
    const g = this.#geo;
    this.#stage.style.left = `${g.left}px`;
    this.#stage.style.width = `${g.W}px`;
    this.#stage.style.setProperty("--tw", `${g.tw}px`);
    this.#stage.style.setProperty("--cw", `${g.cw}px`);
    for (let s = 1; s <= 3; s++) {
      const el = this.#seats[s];
      el.style.transform = `translate(${Math.round(g.seatX[s])}px, ${g.seatY}px)`;
    }
    this.#status.style.top = `${g.statusY}px`;
    this.#hint.style.top = `${g.statusY + 26}px`;
    this.#passRibbon.style.top = `${Math.round((g.trickY + g.th + g.handY) / 2) - 24}px`;
  }

  #render(): void {
    const v = this.#store.view;
    const g = v.game;
    const prev = this.#lastView;
    this.#lastView = v;
    this.#root.classList.toggle("in-game", !!g);
    if (!g) {
      this.#clearAll();
      this.#renderOverlay(v);
      return;
    }
    this.#sky.set(paletteFor(g.round, g.matchRounds));
    const newDeal = v.dealId !== this.#dealId;
    if (newDeal) {
      this.#dealId = v.dealId;
      this.#trickStart = g.trickStart;
      this.#clearTrick(false);
      for (const el of this.#hand.values()) el.remove();
      this.#hand.clear();
    }
    this.#renderTop(g);
    this.#renderSeats(g);
    this.#renderTrick(g, prev);
    this.#renderHand(v, newDeal);
    this.#renderStatus(v);
    this.#renderOverlay(v);
  }

  #clearAll(): void {
    this.#clearTrick(false);
    for (const el of this.#hand.values()) el.remove();
    this.#hand.clear();
    this.#dealId = -1;
  }

  #renderTop(g: GameState): void {
    const r = this.#topbar.querySelector<HTMLDivElement>(".round")!;
    const text = `${g.round} / ${g.matchRounds}`;
    if (r.textContent !== text) r.textContent = text;
  }

  #renderSeats(g: GameState): void {
    for (let s = 1; s <= 3; s++) {
      const p = g.players[s];
      const el = this.#seats[s];
      const count = el.querySelector<HTMLSpanElement>(".count")!;
      const n = String(p.hand.length);
      if (count.textContent !== n) count.textContent = n;
      el.classList.toggle("turn", g.phase === "playing" && g.turn === s);
      el.classList.toggle("low", p.hand.length > 0 && p.hand.length <= 2);
      el.classList.toggle("out", p.hand.length === 0);
      const said = el.querySelector<HTMLDivElement>(".said")!;
      const passed = g.phase === "playing" && p.passed && g.lastPlay !== null;
      const word = p.hand.length === 0 ? "out" : passed ? "pass" : "";
      if (said.textContent !== word) said.textContent = word;
      said.classList.toggle("on", word !== "");
    }
  }

  /** Where a seat's cards come from and go to, in stage px (card centre). */
  #seatPoint(seat: number): [number, number] {
    const g = this.#geo;
    if (seat === HUMAN) return [g.W / 2, g.handY + g.ch / 2];
    return [g.seatX[seat], g.seatY + 27];
  }

  #renderTrick(g: GameState, prev: GameView | null): void {
    // a trick that cleared: everything drifts off toward whoever took it
    if (g.trickStart !== this.#trickStart) {
      this.#trickStart = g.trickStart;
      if (this.#trick.length && g.history.length > 0) this.#clearTrick(true, g.lastBy ?? HUMAN);
    }
    const plays: { at: number; seat: number; cards: Card[] }[] = [];
    for (let i = g.trickStart; i < g.history.length; i++) {
      const r = g.history[i];
      if (r.cards.length) plays.push({ at: i, seat: r.by, cards: r.cards });
    }
    // only the last two plays are on the table: the one to beat and the one it beat
    const keep = plays.slice(-2);
    const keepAt = new Set(keep.map((p) => p.at));
    for (const t of this.#trick.filter((t) => !keepAt.has(t.at))) this.#retire(t);
    this.#trick = this.#trick.filter((t) => keepAt.has(t.at));
    const table = g.rules.table;
    for (const p of keep) {
      if (this.#trick.some((t) => t.at === p.at)) continue;
      const els = p.cards.map((c) => cardEl(c, table));
      for (const el of els) {
        el.classList.add("in-trick");
        this.#trickLayer.appendChild(el);
      }
      // the human's cards leave from where they sat in the hand
      const origins = p.cards.map((c) => {
        const h = this.#hand.get(c);
        if (p.seat === HUMAN && h) {
          const r = h.getBoundingClientRect();
          const sr = this.#stage.getBoundingClientRect();
          return [r.left - sr.left + r.width / 2, r.top - sr.top + r.height / 2] as [number, number];
        }
        return this.#seatPoint(p.seat);
      });
      const shown: TrickShown = { at: p.at, seat: p.seat, els };
      this.#trick.push(shown);
      els.forEach((el, i) => {
        const [ox, oy] = origins[i];
        el.style.transition = "none";
        el.style.transform = `translate(${ox - this.#geo.tw / 2}px, ${oy - this.#geo.th / 2}px) scale(${p.seat === HUMAN ? this.#geo.cw / this.#geo.tw : 0.4}) rotate(${(Math.random() - 0.5) * 16}deg)`;
        el.style.opacity = p.seat === HUMAN ? "1" : "0";
      });
      void nextFrame().then(() => {
        els.forEach((el, i) => {
          el.style.transition = `transform ${FLY_MS}ms cubic-bezier(.2,.8,.2,1) ${i * 26}ms, opacity ${FLY_MS / 2}ms ease ${i * 26}ms`;
          el.style.opacity = "1";
        });
        this.#relayoutTrick();
      });
    }
    void prev;
    this.#relayoutTrick();
  }

  #relayoutTrick(): void {
    const g = this.#geo;
    const n = this.#trick.length;
    this.#trick.forEach((t, k) => {
      const latest = k === n - 1;
      const xs = trickXs(g, t.els.length);
      t.els.forEach((el, i) => {
        if (el.style.transition === "none") return; // still waiting for its first frame
        const y = latest ? g.trickY : g.trickY - g.th * 0.34;
        const s = latest ? 1 : 0.8;
        const tilt = ((t.at * 37 + i * 11) % 7) - 3;
        el.style.transform = `translate(${xs[i]}px, ${y}px) scale(${s}) rotate(${latest ? tilt * 0.4 : tilt}deg)`;
        el.classList.toggle("under", !latest);
        el.style.zIndex = String(latest ? 20 + i : 5 + i);
      });
    });
  }

  #retire(t: TrickShown): void {
    for (const el of t.els) {
      el.style.transition = `opacity 300ms ease`;
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 320);
    }
  }

  #clearTrick(animate: boolean, toward = HUMAN): void {
    const all = this.#trick.flatMap((t) => t.els);
    this.#trick = [];
    if (!animate) {
      for (const el of all) el.remove();
      return;
    }
    const [tx, ty] = this.#seatPoint(toward);
    for (const el of all) {
      el.style.transition = `transform ${CLEAR_MS}ms cubic-bezier(.5,0,.75,0), opacity ${CLEAR_MS}ms ease`;
      el.style.transform = `translate(${tx - this.#geo.tw / 2}px, ${ty - this.#geo.th / 2}px) scale(0.3)`;
      el.style.opacity = "0";
      setTimeout(() => el.remove(), CLEAR_MS + 40);
    }
  }

  #renderHand(v: GameView, dealt: boolean): void {
    const g = v.game;
    if (!g) return;
    const hand = g.players[HUMAN].hand;
    const table = g.rules.table;
    const geo = this.#geo;
    // cards that left the hand (played): the trick has taken their place
    for (const [c, el] of this.#hand) {
      if (!hand.includes(c)) {
        el.remove();
        this.#hand.delete(c);
      }
    }
    const sel = new Set(v.selection);
    const pos = this.#positions(hand, sel);
    const myTurn = humanTurn(g);
    const ready = !!v.exact && myTurn;
    this.#handLayer.classList.toggle("my-turn", myTurn);
    hand.forEach((c, i) => {
      let el = this.#hand.get(c);
      const fresh = !el;
      if (!el) {
        el = cardEl(c, table);
        el.style.width = `${geo.cw}px`;
        el.style.height = `${geo.ch}px`;
        this.#handLayer.appendChild(el);
        this.#hand.set(c, el);
        if (dealt) {
          el.style.transition = "none";
          el.style.transform = `translate(${geo.W / 2 - geo.cw / 2}px, ${geo.trickY - geo.handY}px) scale(0.5)`;
          el.style.opacity = "0";
        }
      }
      el.style.width = `${geo.cw}px`;
      el.style.height = `${geo.ch}px`;
      const on = sel.has(c);
      el.classList.toggle("sel", on);
      el.classList.toggle("dim", !!v.live && !v.live.has(c) && !on);
      el.classList.toggle("ready", on && ready);
      el.style.zIndex = String(on ? 40 + i : i + 1);
      const [x, y] = pos.get(c)!;
      const target = `translate(${x}px, ${on ? y + this.#flickDy : y}px)`;
      if (fresh && dealt) {
        const e = el;
        void nextFrame().then(() => {
          e.style.transition = `transform 460ms cubic-bezier(.2,.8,.2,1) ${i * DEAL_STAGGER_MS}ms, opacity 300ms ease ${i * DEAL_STAGGER_MS}ms`;
          e.style.transform = target;
          e.style.opacity = "1";
        });
      } else {
        if (el.style.transition === "none" && !fresh) el.style.transition = "";
        el.style.transform = target;
      }
    });
    this.#handLayer.style.top = `${geo.handY}px`;
    this.#handLayer.style.height = `${geo.ch}px`;
  }

  /** Rows of the hand: the unselected cards along the bottom, the selected ones above, both centred. */
  #rows(hand: readonly Card[], sel: ReadonlySet<Card>): Record<Zone, { row: Card[]; xs: number[] }> {
    const f = this.#frozen;
    const out = {} as Record<Zone, { row: Card[]; xs: number[] }>;
    for (const zone of ["hand", "stage"] as const) {
      const row = hand.filter((c) => (zone === "stage") === sel.has(c));
      out[zone] = { row, xs: zone === "stage" ? stageXs(this.#geo, row.length) : handXs(this.#geo, row.length) };
      if (f && f.zone === zone) out[zone] = { row: f.row, xs: f.xs };
    }
    return out;
  }

  /** Where each card of the hand sits, x and y relative to the hand's top. */
  #positions(hand: readonly Card[], sel: ReadonlySet<Card>): Map<Card, [number, number]> {
    const rows = this.#rows(hand, sel);
    const pos = new Map<Card, [number, number]>();
    // a frozen row keeps cards that have left it in their slots' places only while they still belong there
    for (const zone of ["hand", "stage"] as const) {
      const { row, xs } = rows[zone];
      row.forEach((c, i) => {
        if ((zone === "stage") === sel.has(c)) pos.set(c, [xs[i], zone === "stage" ? this.#geo.stageY : 0]);
      });
    }
    // a card that changed rows while the other row is frozen: place it in its new row's layout
    for (const zone of ["hand", "stage"] as const) {
      const row = hand.filter((c) => (zone === "stage") === sel.has(c));
      const xs = zone === "stage" ? stageXs(this.#geo, row.length) : handXs(this.#geo, row.length);
      row.forEach((c, i) => {
        if (!pos.has(c)) pos.set(c, [xs[i], zone === "stage" ? this.#geo.stageY : 0]);
      });
    }
    return pos;
  }

  #renderStatus(v: GameView): void {
    const g = v.game!;
    let text = "";
    let hint = "";
    if (g.phase === "playing") {
      if (humanTurn(g)) {
        if (!g.lastPlay) text = needThreeD(g) ? `Lead with the 3${SUITS[suitFace(0, g.rules.table)]}` : "Your lead";
        else text = `Beat ${describe(g.lastPlay, g.rules.table).toLowerCase()}`;
        if (v.exact) hint = "flick up to play";
        else if (v.canPass && !this.#prefs.taught) hint = "← drag left to pass";
        else if (!v.selection.length && !this.#prefs.taught) hint = "tap or swipe to choose";
      }
      // an opponent's turn: their circle breathes, nothing is written
    } else if (g.phase === "roundover") {
      text = g.turn === HUMAN ? "You went out" : `${NAMES[g.turn]} went out`;
    }
    if (this.#status.textContent !== text) this.#status.textContent = text;
    this.#status.classList.toggle("mine", humanTurn(g));
    if (this.#hint.textContent !== hint) this.#hint.textContent = hint;
    this.#hint.classList.toggle("on", hint !== "");
  }

  /* ---------------- overlays: title, round results, the end ---------------- */

  #renderOverlay(v: GameView): void {
    const g = v.game;
    let key = "none";
    if (!g) key = "title";
    else if (g.phase === "scored") key = matchOver(g) ? `final-${g.round}` : `scored-${g.round}`;
    if (key === this.#overlayKey) return;
    this.#overlayKey = key;
    const o = this.#overlay;
    if (key === "none") {
      o.classList.add("hidden");
      return;
    }
    o.innerHTML = "";
    o.classList.remove("hidden");
    if (key === "title") this.#title(o);
    else this.#results(o, g!);
  }

  #title(o: HTMLDivElement): void {
    this.#sky.set(PALETTES[0]);
    o.className = "overlay title";
    o.innerHTML = `
      <div class="title-block">
        <h1>drift</h1>
        <p class="sub">big two · four hands</p>
      </div>
      <button class="begin">begin</button>
      <div class="howto">
        <p><b>tap</b> or <b>swipe</b> along your cards to choose</p>
        <p><b>flick up</b> to play</p>
        <p><b>drag right to left</b> to pass</p>
      </div>
      <div class="toggles"></div>`;
    o.querySelector(".begin")!.addEventListener("click", () => {
      haptic("play");
      void this.#audio.init();
      this.#newMatch();
    });
    this.#toggles(o.querySelector(".toggles")!);
  }

  #newMatch(): void {
    this.#store.act({ type: "NEW_MATCH", seed: seedFor(null, 1), rules: { ...DEFAULT_RULES, table: this.#table() } });
  }

  #table(): TableStyle {
    return this.#tableStyle;
  }

  #tableStyle: TableStyle = "hk";
  setTableStyle(t: TableStyle): void {
    this.#tableStyle = t;
  }

  #results(o: HTMLDivElement, g: GameState): void {
    const over = matchOver(g);
    const deltas = roundDeltas(g) ?? [0, 0, 0, 0];
    const rows = scoreRows(g, deltas);
    const winner = over ? matchWinner(g) : g.turn;
    const pal: Palette = paletteFor(g.round, g.matchRounds);
    o.className = "overlay results";
    const head = over ? (winner === HUMAN ? "you took the mountain" : `${NAMES[winner].toLowerCase()} takes the match`) : winner === HUMAN ? "you went out" : `${NAMES[winner].toLowerCase()} went out`;
    const sub = over ? `${g.matchRounds} rounds` : `round ${g.round} of ${g.matchRounds} · ${pal.name}`;
    o.innerHTML = `
      <div class="panel">
        <p class="sub">${sub}</p>
        <h2>${head}</h2>
        <table>
          ${rows
            .map(
              (r) => `<tr class="${r.seat === HUMAN ? "me" : ""}">
                <td class="who"><span class="swatch" style="--hue:${HUES[r.seat]}"></span>${NAMES[r.seat]}</td>
                <td class="left">${over ? "" : r.cards ? `${r.cards} left` : "out"}</td>
                <td class="delta ${r.delta > 0 ? "up" : r.delta < 0 ? "down" : ""}">${over ? "" : r.delta > 0 ? `+${r.delta}` : String(r.delta)}</td>
                <td class="total">${r.total}</td>
              </tr>`,
            )
            .join("")}
        </table>
        <div class="actions">
          ${over ? `<button class="ghost home">home</button><button class="again">again</button>` : `<button class="next">continue</button>`}
        </div>
      </div>`;
    if (winner === HUMAN) haptic("win");
    if (!this.#prefs.taught) {
      this.#prefs.taught = true;
      savePrefs(this.#prefs);
    }
    o.querySelector(".next")?.addEventListener("click", () => {
      haptic("select");
      this.#store.act({ type: "NEXT_ROUND", seed: seedFor(null, g.round + 1) });
    });
    o.querySelector(".again")?.addEventListener("click", () => {
      haptic("play");
      this.#newMatch();
    });
    o.querySelector(".home")?.addEventListener("click", () => {
      haptic("tick");
      this.#store.act({ type: "QUIT" });
    });
  }

  /* ---------------- the menu ---------------- */

  #toggles(box: HTMLElement): void {
    const p = this.#prefs;
    const items: [keyof Prefs, string][] = [
      ["music", "music"],
      ["sounds", "sounds"],
      ["haptics", "haptics"],
    ];
    box.innerHTML = "";
    for (const [k, label] of items) {
      const b = document.createElement("button");
      b.className = "toggle" + (p[k] ? " on" : "");
      b.textContent = label;
      b.addEventListener("click", () => {
        (p[k] as boolean) = !p[k];
        b.classList.toggle("on", p[k] as boolean);
        this.applyPrefs();
        savePrefs(p);
        void this.#audio.init();
        haptic("tick");
      });
      box.appendChild(b);
    }
  }

  applyPrefs(): void {
    const p = this.#prefs;
    this.#audio.setMusicOn(p.music);
    this.#audio.setSfxOn(p.sounds);
    setHaptics(p.haptics);
    this.#store.setOpts({ gameSpeed: p.speed, difficulty: p.difficulty });
  }

  #openMenu(): void {
    this.#menuOpen = true;
    this.#store.setPaused(true);
    const m = this.#menu;
    const p = this.#prefs;
    m.classList.remove("hidden");
    m.innerHTML = `
      <div class="panel">
        <h2>paused</h2>
        <div class="toggles"></div>
        <div class="choice"><span>opponents</span><div class="seg" data-k="difficulty">
          <button data-v="easy">gentle</button><button data-v="medium">steady</button>
        </div></div>
        <div class="choice"><span>pace</span><div class="seg" data-k="speed">
          <button data-v="slow">calm</button><button data-v="fast">brisk</button>
        </div></div>
        <div class="actions"><button class="ghost leave">leave match</button><button class="resume">resume</button></div>
      </div>`;
    this.#toggles(m.querySelector(".toggles")!);
    for (const seg of m.querySelectorAll<HTMLDivElement>(".seg")) {
      const k = seg.dataset.k as "difficulty" | "speed";
      const sync = () => seg.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", b.dataset.v === p[k]));
      sync();
      seg.addEventListener("click", (e) => {
        const b = (e.target as HTMLElement).closest("button");
        if (!b) return;
        (p as unknown as Record<string, string>)[k] = b.dataset.v!;
        sync();
        savePrefs(p);
        this.applyPrefs();
        haptic("tick");
      });
    }
    m.querySelector(".resume")!.addEventListener("click", () => this.#closeMenu());
    m.querySelector(".leave")!.addEventListener("click", () => {
      this.#closeMenu();
      this.#store.act({ type: "QUIT" });
    });
    m.addEventListener("click", (e) => {
      if (e.target === m) this.#closeMenu();
    });
  }

  #closeMenu(): void {
    if (!this.#menuOpen) return;
    this.#menuOpen = false;
    haptic("tick");
    this.#menu.classList.add("hidden");
    this.#store.setPaused(document.hidden || matchMedia("(orientation: landscape) and (max-height: 500px)").matches);
  }

  get menuOpen(): boolean {
    return this.#menuOpen;
  }

  /* ---------------- gestures ---------------- */

  #local(e: PointerEvent): [number, number] {
    return [e.clientX - this.#geo.left, e.clientY];
  }

  /** Which card of a row is under x (the topmost, rightmost one wins its overlap). */
  #hitIn(xs: readonly number[], x: number): number {
    const n = xs.length;
    for (let i = n - 1; i >= 0; i--) if (x >= xs[i] && x <= xs[i] + this.#geo.cw) return i;
    return x < (xs[0] ?? 0) ? 0 : n - 1;
  }

  /** The row a press at (x, y) lands on, if any. */
  #zoneAt(x: number, y: number): Zone | null {
    const v = this.#store.view;
    const hand = v.game?.players[HUMAN].hand ?? [];
    const rows = this.#rows(hand, new Set(v.selection));
    const g = this.#geo;
    const within = (xs: number[]) => xs.length > 0 && x >= xs[0] - 18 && x <= xs[xs.length - 1] + g.cw + 18;
    const sy = g.handY + g.stageY;
    if (rows.stage.row.length && y >= sy - 16 && y <= sy + g.ch + STAGE_GAP / 2 && within(rows.stage.xs)) return "stage";
    if (rows.hand.row.length && y >= g.handY - STAGE_GAP / 2 && y <= g.handY + g.ch + 30 && within(rows.hand.xs)) return "hand";
    return null;
  }

  #down(e: PointerEvent): void {
    if (this.#gesture.kind !== "none") return;
    const v = this.#store.view;
    const g = v.game;
    if (!g || g.phase !== "playing" || this.#menuOpen) return;
    if ((e.target as HTMLElement).closest("button")) return;
    const [x, y] = this.#local(e);
    try {
      this.#stage.setPointerCapture(e.pointerId);
    } catch {
      // a pointer that already went away
    }
    const pts: [number, number, number][] = [[x, y, e.timeStamp]];
    const zone = this.#zoneAt(x, y);
    if (zone) {
      const { row, xs } = this.#rows(g.players[HUMAN].hand, new Set(v.selection))[zone];
      const i0 = this.#hitIn(xs, x);
      this.#gesture = { kind: "hand", zone, row, xs, id: e.pointerId, x0: x, y0: y, i0, mode: "?", base: v.selection.slice(), last: i0, pts };
    } else {
      this.#gesture = { kind: "table", id: e.pointerId, x0: x, y0: y, armed: false, pts };
    }
  }

  #move(e: PointerEvent): void {
    const ges = this.#gesture;
    if (ges.kind === "none" || e.pointerId !== ges.id) return;
    const [x, y] = this.#local(e);
    ges.pts.push([x, y, e.timeStamp]);
    if (ges.pts.length > 6) ges.pts.shift();
    const dx = x - ges.x0;
    const dy = y - ges.y0;
    if (ges.kind === "hand") {
      if (ges.mode === "?" && Math.hypot(dx, dy) > MOVE_SLOP) {
        if (-dy > Math.abs(dx) * 0.9) {
          ges.mode = "flick";
          // flicking a card in the hand with nothing picked: that card is the play
          if (ges.zone === "hand" && !this.#store.view.selection.length && ges.row[ges.i0] !== undefined) this.#store.setSelection([ges.row[ges.i0]]);
        } else {
          // a swipe: the row stays put under the finger while it paints, then closes up on release
          ges.mode = "paint";
          this.#frozen = { zone: ges.zone, row: ges.row, xs: ges.xs };
          this.#paint(ges, ges.i0);
        }
      }
      if (ges.mode === "paint") {
        const i = this.#hitIn(ges.xs, x);
        if (i !== ges.last) this.#paint(ges, i);
      } else if (ges.mode === "flick") {
        this.#flickDy = Math.min(0, dy * 0.85);
        this.#handLayer.classList.add("dragging");
        this.#renderHand(this.#store.view, false);
      }
      return;
    }
    // table: a drag to the left is a pass
    const g = this.#geo;
    if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 0.8) {
      const f = Math.min(1, -dx / (g.W * PASS_FRACTION));
      this.#passRibbon.style.opacity = String(0.25 + f * 0.75);
      this.#passRibbon.style.transform = `translateX(${Math.round(dx * 0.5)}px)`;
      this.#passRibbon.classList.toggle("armed", f >= 1);
      this.#passRibbon.classList.toggle("blocked", !this.#store.view.canPass);
      if (f >= 1 && !ges.armed) {
        ges.armed = true;
        haptic("tick");
      } else if (f < 1) ges.armed = false;
    } else {
      this.#passRibbon.style.opacity = "0";
    }
  }

  #paint(ges: Extract<Gesture, { kind: "hand" }>, i: number): void {
    const hand = this.#store.view.game?.players[HUMAN].hand ?? [];
    const lo = Math.min(ges.i0, i);
    const hi = Math.max(ges.i0, i);
    const range = new Set(ges.row.slice(lo, hi + 1));
    const sel = new Set(ges.base);
    // a swipe along the hand picks cards up; along the selected row, it puts them back
    for (const c of range) {
      if (ges.zone === "hand") sel.add(c);
      else sel.delete(c);
    }
    ges.last = i;
    const next = hand.filter((c) => sel.has(c));
    const cur = this.#store.view.selection;
    if (next.length !== cur.length || next.some((c) => !cur.includes(c))) {
      this.#store.setSelection(next);
      this.#audio.play(next.length > cur.length ? "select" : "deselect");
      haptic("tick");
    }
  }

  #velocity(pts: [number, number, number][]): [number, number] {
    if (pts.length < 2) return [0, 0];
    const a = pts[0];
    const b = pts[pts.length - 1];
    const dt = Math.max(1, b[2] - a[2]);
    return [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt];
  }

  #up(e: PointerEvent): void {
    const ges = this.#gesture;
    if (ges.kind === "none" || e.pointerId !== ges.id) return;
    this.#gesture = { kind: "none" };
    const [x, y] = this.#local(e);
    ges.pts.push([x, y, e.timeStamp]);
    const dx = x - ges.x0;
    const dy = y - ges.y0;
    const [vx, vy] = this.#velocity(ges.pts);
    const v = this.#store.view;
    const g = v.game;
    if (!g) return;
    if (ges.kind === "hand") {
      if (this.#frozen) {
        this.#frozen = null;
        this.#renderHand(this.#store.view, false);
      }
      if (ges.mode === "?") {
        const c = ges.row[ges.i0];
        if (c !== undefined) {
          const on = !v.selection.includes(c);
          this.#store.toggleCard(c);
          haptic(on ? "select" : "tick");
        }
      } else if (ges.mode === "flick") {
        this.#flickDy = 0;
        this.#handLayer.classList.remove("dragging");
        const flung = -dy > FLICK_DIST || (-vy > FLICK_SPEED && -dy > 24);
        if (flung) this.#tryPlay();
        else this.#renderHand(this.#store.view, false);
      }
      return;
    }
    // table
    this.#passRibbon.style.opacity = "0";
    this.#passRibbon.style.transform = "";
    this.#passRibbon.classList.remove("armed");
    const far = -dx > this.#geo.W * PASS_FRACTION || (-vx > PASS_SPEED && -dx > 40);
    if (far && Math.abs(dx) > Math.abs(dy) * 0.8) this.#tryPass();
    else if (Math.hypot(dx, dy) < MOVE_SLOP && v.selection.length) {
      // a tap on the empty table puts the selection back down
      this.#store.setSelection([]);
      this.#audio.play("deselect");
      haptic("tick");
    }
  }

  #cancel(): void {
    this.#gesture = { kind: "none" };
    this.#frozen = null;
    this.#flickDy = 0;
    this.#handLayer.classList.remove("dragging");
    this.#passRibbon.style.opacity = "0";
    this.#renderHand(this.#store.view, false);
  }

  #tryPlay(): void {
    const v = this.#store.view;
    const g = v.game;
    if (g && humanTurn(g) && v.exact) {
      haptic("play");
      this.#store.act({ type: "PLAY", player: HUMAN, cards: v.exact.cards });
      return;
    }
    this.#deny(g && !humanTurn(g) ? "wait for your turn" : v.selection.length ? "that doesn't beat it" : "choose cards first");
  }

  #tryPass(): void {
    const v = this.#store.view;
    const g = v.game;
    if (g && v.canPass) {
      haptic("pass");
      this.#store.act({ type: "PASS", player: HUMAN });
      this.#audio.passBass();
      return;
    }
    this.#deny(g && humanTurn(g) ? "it's your lead" : "wait for your turn");
  }

  #deny(why: string): void {
    haptic("deny" satisfies Haptic);
    this.#renderHand(this.#store.view, false);
    for (const el of this.#hand.values()) if (el.classList.contains("sel")) el.animate([{ translate: "0 0" }, { translate: "-6px 0" }, { translate: "6px 0" }, { translate: "-3px 0" }, { translate: "0 0" }], { duration: 300, easing: "ease-out" });
    this.#hint.textContent = why;
    this.#hint.classList.add("on", "warn");
    setTimeout(() => {
      this.#hint.classList.remove("warn");
      this.#renderStatus(this.#store.view);
    }, 1400);
  }
}
