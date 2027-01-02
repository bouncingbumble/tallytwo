/**
 * The table's geometry, as whole logical px of the 440-px canvas (render/scale.ts). Pure, zero
 * DOM, unit-tested (tableLayout.test.ts).
 *
 *     corner chip chip chip menu      an oval of felt on the wood, edge to edge: across the top,
 *     ...... trick .........      the round on a plaque, the three opponents' chips and
 *     you      mine      buttons      the menu on a plaque; the trick staggered beneath, the
 *     hand ....................      player's own play in the middle under the top one's, the
 *                                      player's chip bottom-left and the buttons bottom-right
 *
 * The table runs edge to edge with only EDGE (16) to clear the rounded corners. The notch /
 * Dynamic Island is cleared by `clear` on both sides alike, wherever it is, so the table stays
 * centred on the screen: the oval is drawn edge to edge, and everything on it steps in.
 */
import { CARD_H, PILE_STEP } from "./fanLayout";
import { LOGICAL_H, PLAY_CARD_H, PLAY_CARD_W, PLAY_SLACK_PT } from "./scale";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Clears the screen's rounded corners on both sides. */
export const EDGE = 16;
/** Row gap between the felt and the hand, and the table's top and bottom padding. */
export const ROW_GAP = 2;
export const PAD_Y = 2;
/** The hand row: the 128-px cards overhang the felt's edge by 6 px. */
export const HAND_H = CARD_H - 6;
/** How far the hand's cards reach up over the felt at rest: the overhang. */
export const HAND_OVERHANG = 6;
/** The felt's inner padding: top, sides, bottom. */
export const FELT_PAD = { top: 2, x: 8, bottom: 6 } as const;
/** The top-left corner (round and tally) and the top-right one (the menu), beside the badges. */
export const CORNER_W = 84;
/** The same width as the corner, so the chips between them sit in the middle of the screen. */
export const MENU_W = CORNER_W;
/** The top row: a slim chip, one 56-px portrait tall plus 2 px above and below. */
export const BADGE_H = 60;
/** The trick keeps this far in from the felt's sides, inside the oval's curve. */
export const PLAYS_INSET = 16;
/** Gap between the badges, and between the badges and the trick area. */
export const BADGE_GAP = 6;
export const BADGE_ROW_GAP = 2;
/** The hand strip's horizontal padding inside its row. */
export const HAND_PAD_X = 8;
/** The portraits' aspect: 96x104 sprites. */
export const FACE_ASPECT = 96 / 104;
/** A play slot is the small card plus 2 px. */
export const SLOT_H = PLAY_CARD_H + PLAY_SLACK_PT;
/** A five-card hand in a narrow slot overlaps more than PILE_STEP, but never below this. */
export const MIN_PILE_STEP = 12;
/**
 * The band just above the hand: one control tall, BAND_GAP over the resting cards. A selected card
 * under the buttons lifts behind them (the buttons are drawn above the hand and take the tap).
 */
export const BAND_H = 60;
export const BAND_GAP = 4;
/** The buttons: Pass, with Play when Flick to play is off and Hint when Hints are on, side by side. */
export const CTRL_BTN_W = 92;
export const CTRL_GAP = 6;
export const controlsWidth = (n: number): number => n * CTRL_BTN_W + Math.max(0, n - 1) * CTRL_GAP;
/** The player's play: room for a five-card hand at full spread. */
export const MINE_W = PLAY_CARD_W + 4 * PILE_STEP;
/** The least gap between the player's play and the buttons. */
export const BAND_SPLIT = 8;
/** The middle row of plays steps down from the top row by at most this much. */
export const MIDDLE_STAGGER = 57;

export interface TableInput {
  /** The canvas width in logical px (render/scale.ts fitScale). */
  width: number;
  /** Notch clearance, logical px, applied to both sides (clearFor). */
  clear: number;
  /** How many buttons the band shows (1-3). */
  buttons: number;
}

export interface TableLayout {
  felt: Rect;
  /** The round, top-left of the felt. */
  corner: Rect;
  /** The player's own chip, bottom-left in the band, as wide as an opponent's. */
  you: Rect;
  /** The menu button's square, top-right of the felt. */
  menu: Rect;
  /** The opponents' chips, by seat, left to right across the top. */
  badges: Record<number, Rect>;
  /** The trick's area under the badges. */
  plays: Rect;
  /** Each seat's play slot (absolute): Dusty (2) on top, Marshal (1) and Lucky (3) in the middle, the human (0) at the bottom. */
  slots: Record<number, Rect>;
  /** The buttons, at the right of the band just above the hand (right-aligned inside it). */
  controls: Rect;
  /** The hand row (the saloon fills it). */
  handRow: Rect;
  /** Where the fan lays out: the hand row inside its padding. */
  fan: Rect;
}

/**
 * The notch clearance beyond EDGE, from the safe-area insets in logical px: the larger side's,
 * kept on both sides so the table never sits off centre (turning the phone over moves the
 * island, not the layout).
 */
export function clearFor(safeL: number, safeR: number): number {
  return Math.max(0, Math.round(Math.max(safeL, safeR) - EDGE));
}

export function tableLayout({ width, clear, buttons }: TableInput): TableLayout {
  const W = Math.floor(width);
  const mainW = Math.max(0, W - 2 * EDGE);
  const feltH = LOGICAL_H - 2 * PAD_Y - ROW_GAP - HAND_H;
  const felt = { x: EDGE, y: PAD_Y, w: mainW, h: feltH };

  const innerX = felt.x + FELT_PAD.x + clear;
  const innerR = felt.x + felt.w - FELT_PAD.x - clear;
  const innerW = Math.max(0, innerR - innerX);
  const top = felt.y + FELT_PAD.top;
  const corner = { x: innerX, y: top, w: CORNER_W, h: BADGE_H };
  const menu = { x: innerR - MENU_W, y: top, w: MENU_W, h: BADGE_H };
  // the band: just above where a selected card reaches
  const handRow = { x: EDGE, y: felt.y + felt.h + ROW_GAP, w: mainW, h: HAND_H };
  const bandY = handRow.y - HAND_OVERHANG - BAND_GAP - BAND_H;

  const playsY = top + BADGE_H + BADGE_ROW_GAP;
  const playsH = Math.max(SLOT_H, felt.y + felt.h - FELT_PAD.bottom - playsY);
  // the three chips in one row between the corner's plaque and the menu's
  const badgesX = corner.x + CORNER_W + BADGE_GAP;
  const colW = Math.floor((menu.x - BADGE_GAP - badgesX - 2 * BADGE_GAP) / 3);
  const badges: Record<number, Rect> = {};
  for (let i = 0; i < 3; i++) badges[i + 1] = { x: badgesX + i * (colW + BADGE_GAP), y: top, w: colW, h: BADGE_H };
  const plays = { x: innerX + PLAYS_INSET, y: playsY, w: Math.max(0, innerW - 2 * PLAYS_INSET), h: playsH };
  const controlsW = Math.min(controlsWidth(Math.max(1, buttons)), innerW);
  const controls = { x: innerR - controlsW, y: bandY, w: controlsW, h: BAND_H };
  const you = { x: innerX, y: bandY, w: colW, h: BAND_H };

  // Row tops: the bottom row flush with the bottom; the middle row staggered down from the top,
  // but never into the band (the right side's play sits right above the buttons), whole px.
  const bottom = Math.max(0, plays.h - SLOT_H);
  const middle = Math.max(0, Math.min(MIDDLE_STAGGER, bandY - BAND_GAP - SLOT_H - plays.y));
  const halfW = Math.floor(plays.w / 2) - 4;
  // the player's own play: centred under the top one's, nudged left only to keep off the buttons
  const mineX = Math.max(plays.x, you.x + you.w + BAND_SPLIT, Math.min(Math.round(plays.x + (plays.w - MINE_W) / 2), controls.x - BAND_SPLIT - MINE_W));
  const slots: Record<number, Rect> = {
    2: { x: plays.x, y: plays.y, w: plays.w, h: SLOT_H },
    1: { x: plays.x, y: plays.y + middle, w: halfW, h: SLOT_H },
    3: { x: plays.x + plays.w - halfW, y: plays.y + middle, w: halfW, h: SLOT_H },
    0: { x: mineX, y: plays.y + bottom, w: Math.max(PLAY_CARD_W, Math.min(MINE_W, controls.x - BAND_SPLIT - mineX)), h: SLOT_H },
  };

  const fan = { x: handRow.x + HAND_PAD_X + clear, y: handRow.y, w: Math.max(0, mainW - 2 * HAND_PAD_X - 2 * clear), h: HAND_H };
  return { felt, corner, you, menu, badges, plays, slots, controls, handRow, fan };
}

/** Where a play sits in its slot: under its player's badge. */
export type Align = "start" | "center" | "end";
export const SLOT_ALIGN: Record<number, Align> = { 0: "center", 1: "start", 2: "center", 3: "end" };

export interface PileLayout {
  /** Each card's left edge in the slot. */
  xs: number[];
  /** Where the cards meet as a stack before they spread: the middle of the span. */
  cx: number;
}

/** An n-card play's x positions in a slot `slotW` wide, aligned under its seat's badge. */
export function pileLayout(n: number, slotW: number, align: Align, cardW = PLAY_CARD_W): PileLayout {
  const step = n > 1 ? Math.max(MIN_PILE_STEP, Math.min(PILE_STEP, Math.floor((slotW - cardW) / (n - 1)))) : 0;
  const span = n ? cardW + (n - 1) * step : 0;
  const x0 = Math.max(0, align === "start" ? 0 : align === "end" ? slotW - span : Math.floor((slotW - span) / 2));
  return { xs: Array.from({ length: n }, (_, i) => x0 + i * step), cx: x0 + Math.floor((span - cardW) / 2) };
}
