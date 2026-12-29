/**
 * The hand's gestures, as pure functions. Every press on the hand becomes exactly one gesture;
 * HandView (phaser/table/Hand.ts) only feeds pointer positions and times in and acts on
 * the answer, so the arbitration is tested here without a renderer.
 *
 *   tap      released without travelling DRAG_THRESHOLD, however slowly   toggles the card
 *   move     dragged, mostly sideways or down                             the card follows the finger to a new slot
 *   flick    dragged, mostly upward                                       the chosen cards (this one too) go up to be played
 *
 * With Flick to play off, an upward drag moves the card too. Positions are logical px.
 */
import type { FanLayout } from "./fanLayout";

/** A pointer that travels this far (logical px) is dragging; anything less is a thumb's wobble on a tap. */
export const DRAG_THRESHOLD = 12;
/** A selection dragged up at least this far (logical px) and released plays. */
export const FLICK_DISTANCE = 40;
/** ...or released this fast upward (logical px per ms) once it has moved FLICK_MIN. */
export const FLICK_SPEED = 0.6;
export const FLICK_MIN = 16;
/** How far the dragged selection may be pulled up (logical px): it never leaves the felt's lower half. */
export const FLICK_MAX = 140;

export type Gesture = "tap" | "move" | "flick";

/** What a press at (x0, y0) has become with the pointer at (x, y), or null while it is still a tap. The first answer is final. */
export function resolveGesture(x0: number, y0: number, x: number, y: number, flick: boolean): Exclude<Gesture, "tap"> | null {
  const dx = x - x0;
  const dy = y - y0;
  if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return null;
  return flick && -dy > Math.abs(dx) ? "flick" : "move";
}

/**
 * The card index under fan-x `x`: each card owns its exposed strip (from its left edge to the
 * next card's), and the last card its whole width, so thin overlapped strips still register.
 * Clamped to the hand; -1 for an empty hand.
 */
export function cardIndexAt(x: number, f: FanLayout): number {
  const n = f.xs.length;
  if (n === 0) return -1;
  if (f.step <= 0) return 0;
  return Math.max(0, Math.min(n - 1, Math.floor((x - f.x0) / f.step)));
}

/** A released flick plays when it was pulled far enough, or flung fast enough. dy < 0 is up; vy in px/ms. */
export const flickPlays = (dy: number, vy: number): boolean => -dy >= FLICK_DISTANCE || (-dy >= FLICK_MIN && -vy >= FLICK_SPEED);
