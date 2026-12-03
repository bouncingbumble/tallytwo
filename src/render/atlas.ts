/**
 * Where a card lives in cards_atlas.png (13 columns x 4 rows of 96x128 cells).
 *
 * The engine and the atlas disagree on BOTH axes:
 *   engine suits are strengths; at a table each wears a face (cards.ts suitFace), and the
 *   faces ♦ ♣ ♥ ♠ (0..3) sit in the atlas rows ♦ ♠ ♥ ♣
 *   engine ranks run 3..K, A, 2 (0..12); the atlas columns run A, 2, 3..K
 * Get either table wrong and the game is still "right" — it just draws the wrong card.
 * atlas.test.ts pins three cells so that failure is loud.
 */
import { type Card, rank, suitFace } from "../engine/cards";
import type { TableStyle } from "../engine/rules";

export const CELL_W = 96;
export const CELL_H = 128;
export const ATLAS_COLS = 13;
export const ATLAS_ROWS = 4;

/** suit face (♦ ♣ ♥ ♠) -> atlas row */
export const ATLAS_ROW: readonly number[] = [0, 3, 2, 1];
/** engine rank index -> atlas column */
export const ATLAS_COL: readonly number[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 1];

export interface SpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The cell of card `v` at `table`, in art pixels. */
export function spriteFor(v: Card, table: TableStyle = "hk"): SpriteRect {
  const { col, row } = atlasCell(v, table);
  return { x: col * CELL_W, y: row * CELL_H, w: CELL_W, h: CELL_H };
}

/** The atlas column and row of card `v` at `table`. */
export const atlasCell = (v: Card, table: TableStyle = "hk"): { col: number; row: number } => ({ col: ATLAS_COL[rank(v)], row: ATLAS_ROW[suitFace(v, table)] });
