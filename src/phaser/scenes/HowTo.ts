/**
 * How to play: five pages, one picture each with a heading over it and one line under it (copy.ts),
 * Back and Next along the bottom. It starts no music of its own: the audio director derives the
 * results loop from sheet === "howto".
 */
import type { Card } from "../../engine/cards";
import type { AssetName } from "../../assets/names";
import { COPY } from "../../game/copy";
import { PLAY_CARD_H, PLAY_CARD_W } from "../../render/scale";
import { art } from "../art";
import { CardView, backImage } from "../cards";
import { text } from "../paint";
import { C, CSS, FS_BODY, FS_EM, TAP, WESTERN } from "../theme";
import { target } from "../probe";
import { Button } from "../widgets";
import { SheetScene } from "./sheet";

const h = COPY.howto;
/** The picture's height: every page is as tall, so the buttons never move. */
const PICTURE_H = 244;
const REGULARS: readonly AssetName[] = ["p_marshal", "p_outlaw", "p_gambler"];
/** A card by rank (0 = the 3 … 12 = the 2) and suit strength (0-3). */
const card = (rank: number, suit: number): Card => rank * 4 + suit;

/** The five-card hands, weakest first (the order of COPY.howto.hands). */
const FIVES: readonly (readonly Card[])[] = [
  [card(2, 0), card(3, 2), card(4, 1), card(5, 3), card(6, 0)],
  [card(1, 2), card(3, 2), card(6, 2), card(8, 2), card(10, 2)],
  [card(7, 0), card(7, 1), card(7, 3), card(1, 0), card(1, 2)],
  [card(9, 0), card(9, 1), card(9, 2), card(9, 3), card(0, 1)],
  [card(5, 3), card(6, 3), card(7, 3), card(8, 3), card(9, 3)],
];

export class HowToScene extends SheetScene {
  #page = 0;
  readonly #pages: readonly { title: string; line: string; draw: (y: number) => void }[] = [
    { title: h.goalTitle, line: h.goal, draw: (y) => this.#goal(y) },
    { title: h.orderTitle, line: h.order, draw: (y) => this.#order(y) },
    { title: h.beatTitle, line: h.beat, draw: (y) => this.#beat(y) },
    { title: h.fiveTitle, line: h.five, draw: (y) => this.#fives(y) },
    { title: h.clearTitle, line: h.clear, draw: (y) => this.#clear(y) },
  ];

  constructor() {
    super("HowTo");
  }

  carry(): Record<string, unknown> {
    return { ...super.carry(), page: this.#page };
  }

  protected build(): number {
    const c = this.content;
    const w = this.innerW;
    const last = this.#pages.length - 1;
    this.#page = Math.max(0, Math.min(last, Number(this.carried.page) || 0));
    const page = this.#pages[this.#page];
    let y = this.top;
    c.add(text(this, w / 2, y, page.title, { size: 26, font: WESTERN, color: CSS.amber, align: "center" }).setOrigin(0.5, 0));
    y += 40;
    page.draw(y);
    y += PICTURE_H;
    c.add(text(this, w / 2, y, page.line, { size: FS_EM, align: "center", wrap: w }).setOrigin(0.5, 0));
    y += 34;

    // Back, a dot a page, Next (Got it on the last)
    const go = (d: number) => this.scene.restart({ resumed: true, carry: { page: this.#page + d } });
    const bw = 180;
    if (this.#page > 0) {
      const back = new Button(this, 0, y, bw, TAP, h.back, { kind: "ghost", onClick: () => go(-1) });
      c.add(back);
      target(this, "howto.back", back, { w: bw, h: TAP });
    }
    this.#pages.forEach((_, i) => c.add(this.add.circle(w / 2 + (i - last / 2) * 20, y + TAP / 2, 5, i === this.#page ? C.amber : C.oakLight)));
    const end = this.#page === last;
    const next = new Button(this, w - bw, y, bw, TAP, end ? h.gotIt : h.next, { kind: "primary", onClick: () => (end ? this.close() : go(1)) });
    c.add(next);
    target(this, end ? "howto.gotIt" : "howto.next", next, { w: bw, h: TAP });
    return y + TAP;
  }

  /* ---------------- the pictures ---------------- */

  /** Cards face up from left edge `x`, `step` apart. */
  #cards(x: number, y: number, vs: readonly Card[], step: number): void {
    vs.forEach((v, i) => this.content.add(new CardView(this, Math.round(x + i * step) + PLAY_CARD_W / 2, y + PLAY_CARD_H / 2, v, PLAY_CARD_W, PLAY_CARD_H)));
  }

  #label(x: number, y: number, s: string, color: string = CSS.bone, size = FS_BODY): void {
    this.content.add(text(this, x, y, s, { size, color, bold: true, align: "center" }).setOrigin(0.5, 0));
  }

  /** You are out and collect; each regular pays for what is left in hand. */
  #goal(y: number): void {
    const left = [4, 2, 5];
    const col = this.innerW / 4;
    const faces: readonly AssetName[] = ["wanted", ...REGULARS];
    faces.forEach((face, i) => {
      const cx = Math.round(col * i + col / 2);
      const [fw, fh] = i === 0 ? [90, 104] : [96, 104];
      this.content.add(art(this, Math.round(cx - fw / 2), y + 4, face, fw, fh));
      if (i === 0) {
        this.#label(cx, y + 130, COPY.topbar.you, CSS.bone, 22);
        this.#label(cx, y + 164, `+${left.reduce((a, b) => a + b, 0)}`, CSS.good, 34);
        return;
      }
      const n = left[i - 1];
      for (let k = 0; k < n; k++) this.content.add(backImage(this, cx + (k - (n - 1) / 2) * 16, y + 154, 54, 72));
      this.#label(cx, y + 198, `−${n}`, CSS.dust, 26);
    });
  }

  /** The thirteen ranks low to high, and one rank's four suits. */
  #order(y: number): void {
    const w = this.innerW;
    this.#cards(0, y + 4, Array.from({ length: 13 }, (_, r) => card(r, 3)), (w - PLAY_CARD_W) / 12);
    const step = PLAY_CARD_W + 10;
    const x = Math.round((w - PLAY_CARD_W - 3 * step) / 2);
    this.#cards(x, y + 132, [0, 1, 2, 3].map((s) => card(9, s)), step);
    for (const ly of [y + 104, y + 170]) {
      const inset = ly > y + 110 ? x - 56 : 36;
      this.#label(inset, ly, h.low, CSS.dust);
      this.#label(w - inset, ly, h.high, CSS.amber);
    }
  }

  /** What is down, and what beats it: a single, a pair, five cards. */
  #beat(y: number): void {
    const rows: readonly [string, number, readonly (readonly Card[])[]][] = [
      [h.onTable, y, [[card(4, 1)], [card(2, 0), card(2, 2)], FIVES[0]]],
      [h.youPlay, y + 122, [[card(8, 2)], [card(6, 1), card(6, 3)], FIVES[1]]],
    ];
    const cols = [200, 360, 550];
    rows.forEach(([label, ry, plays], r) => {
      this.content.add(text(this, 0, ry + 40, label, { size: FS_EM, color: r ? CSS.amber : CSS.dust, bold: true, wrap: 130 }));
      plays.forEach((p, i) => {
        const step = p.length === 5 ? 28 : 40;
        this.#cards(Math.round((cols[i] / 648) * this.innerW - (PLAY_CARD_W + (p.length - 1) * step) / 2), ry + 6, p, step);
      });
    });
  }

  /** The five hands, numbered weakest to strongest: three over two. */
  #fives(y: number): void {
    const step = 26;
    const span = PLAY_CARD_W + 4 * step;
    const col = this.innerW / 3;
    FIVES.forEach((f, i) => {
      const top = i < 3;
      const cx = top ? col * (i + 0.5) : col * (i - 3 + 1);
      const ry = top ? y : y + 122;
      this.#cards(Math.round(cx - span / 2), ry, f, step);
      this.#label(Math.round(cx), ry + PLAY_CARD_H + 1, h.hands[i], i === 4 ? CSS.amber : CSS.bone);
    });
  }

  /** Your play stands, all three pass, and the lead is yours. */
  #clear(y: number): void {
    const col = this.innerW / 4;
    this.#cards(Math.round(col / 2 - (PLAY_CARD_W + 40) / 2), y + 54, [card(12, 1), card(12, 3)], 40);
    this.#label(Math.round(col / 2), y + 162, COPY.topbar.you, CSS.amber, 22);
    REGULARS.forEach((face, i) => {
      const cx = Math.round(col * (i + 1.5));
      this.content.add(art(this, cx - 48, y + 48, face).setTint(0x9a9080));
      this.#label(cx, y + 162, h.pass, CSS.dust, 22);
    });
  }
}
