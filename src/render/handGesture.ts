/**
 * The hand's gestures, as pure functions. Every press on the hand becomes exactly one gesture;
 * HandView (phaser/table/Hand.ts) only feeds pointer positions and times in and acts on
 * the answer, so the arbitration is tested here without a renderer.
 *
 *   tap      released before it moved DRAG_THRESHOLD and before GESTURE.holdMs   toggles the card
 *   flick    moved, mostly upward, starting on a selected card                    drag the selection to play it
 *   hold     held still for GESTURE.holdMs, or moved any other way                pick the card up to rearrange
 *
 * With Flick to play off, a move that would flick rearranges. Positions are logical px.
 */
import type { FanLayout } from "./fanLayout";

/** A pointer that travels this far (logical px) is moving, not tapping or holding. */
export const DRAG_THRESHOLD = 4;
/** A selection dragged up at least this far (logical px) and released plays. */
export const FLICK_DISTANCE = 40;
/** ...or released this fast upward (logical px per ms) once it has moved FLICK_MIN. */
export const FLICK_SPEED = 0.6;
export const FLICK_MIN = 16;
/** How far the dragged selection may be pulled up (logical px): it never leaves the felt's lower half. */
export const FLICK_MAX = 140;

export type Gesture = "tap" | "flick" | "hold";

export interface GestureOpts {
  flick: boolean;
  holdMs: number;
}

export interface Press {
  x: number;
  y: number;
  t: number;
  /** The pressed card was selected at the press. */
  onSelected: boolean;
}

/**
 * What a press has become by now, or null while it is still undecided. Call on every move and
 * once more at the hold time; the first non-null answer is final.
 */
export function resolveGesture(p: Press, x: number, y: number, t: number, o: GestureOpts): Gesture | null {
  // Undecided this long means it was held still (every earlier move fell inside DRAG_THRESHOLD,
  // or it would have been decided then): a hold, even if the first answer comes with a big move
  // because the hold timer's frame was late.
  if (t - p.t >= o.holdMs) return "hold";
  const dx = x - p.x;
  const dy = y - p.y;
  if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return null;
  const upward = -dy > Math.abs(dx);
  if (upward && p.onSelected && o.flick) return "flick";
  return "hold";
}

/** What a press that is released undecided was: a tap (a hold resolves before release). */
export const releasedAs = (decided: Gesture | null): Gesture => decided ?? "tap";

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

