/**
 * The hand's gesture arbitration: a tap may be slow and may wobble, a sideways drag moves the card,
 * an upward one flicks; the fan hit-test gives each card its exposed strip.
 */
import { expect, test } from "vitest";
import { fanLayout } from "./fanLayout";
import { DRAG_THRESHOLD, FLICK_DISTANCE, cardIndexAt, flickPlays, resolveGesture } from "./handGesture";

const from = (dx: number, dy: number, flick = true) => resolveGesture(100, 50, 100 + dx, 50 + dy, flick);

test("a thumb's wobble is still a tap", () => {
  expect(from(0, 0)).toBeNull();
  expect(from(DRAG_THRESHOLD - 1, 0)).toBeNull();
  expect(from(-7, -7)).toBeNull();
});

test("dragging sideways or down moves the card", () => {
  expect(from(DRAG_THRESHOLD, 0)).toBe("move");
  expect(from(-20, -10)).toBe("move");
  expect(from(2, 30)).toBe("move");
});

test("dragging up flicks; with Flick to play off it moves the card", () => {
  expect(from(5, -20)).toBe("flick");
  expect(from(5, -20, false)).toBe("move");
});

test("cardIndexAt: each card owns its exposed strip, the last card its whole width, clamped", () => {
  const f = fanLayout(13, 504); // step 34, x0 0
  expect(f.step).toBe(34);
  expect(cardIndexAt(0, f)).toBe(0);
  expect(cardIndexAt(33, f)).toBe(0);
  expect(cardIndexAt(34, f)).toBe(1);
  expect(cardIndexAt(12 * 34 + 90, f)).toBe(12); // deep inside the last card's face
  expect(cardIndexAt(-50, f)).toBe(0);
  expect(cardIndexAt(9999, f)).toBe(12);
  expect(cardIndexAt(10, fanLayout(1, 504))).toBe(0);
  expect(cardIndexAt(10, fanLayout(0, 504))).toBe(-1);
});

test("flickPlays: far enough, or fast enough past a minimum; never downward", () => {
  expect(flickPlays(-FLICK_DISTANCE, 0)).toBe(true);
  expect(flickPlays(-FLICK_DISTANCE + 1, 0)).toBe(false);
  expect(flickPlays(-20, -1)).toBe(true);
  expect(flickPlays(-10, -2)).toBe(false);
  expect(flickPlays(30, -2)).toBe(false);
});
