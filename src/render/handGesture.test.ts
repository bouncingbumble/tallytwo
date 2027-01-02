/**
 * handGesture.ts: every press resolves to exactly one gesture, from synthetic pointer traces;
 * the fan hit-test gives each card its exposed strip; a move rearranges; a flick plays by distance or speed.
 */
import { expect, test } from "vitest";
import { GESTURE } from "../game/timing";
import { fanLayout } from "./fanLayout";
import { DRAG_THRESHOLD, FLICK_DISTANCE, type GestureOpts, type Press, cardIndexAt, flickPlays, releasedAs, resolveGesture } from "./handGesture";

const ON: GestureOpts = { flick: true, holdMs: GESTURE.holdMs };
const press = (onSelected = false): Press => ({ x: 100, y: 50, t: 0, onSelected });

/** Feed a trace of [x, y, t] points; the first decided gesture wins, as in HandView. */
function run(p: Press, trace: [number, number, number][], o: GestureOpts = ON): string {
  for (const [x, y, t] of trace) {
    const g = resolveGesture(p, x, y, t, o);
    if (g) return g;
  }
  return releasedAs(null);
}

test("a quick press and release that never moved is a tap", () => {
  expect(run(press(), [[101, 51, 40], [102, 50, 90]])).toBe("tap");
  expect(run(press(), [[100 + DRAG_THRESHOLD - 1, 50, 100]])).toBe("tap");
});

test("held still for GESTURE.holdMs is a hold (pick up to rearrange), even if it moves afterwards", () => {
  expect(run(press(), [[101, 50, GESTURE.holdMs - 1], [101, 50, GESTURE.holdMs], [180, 50, 400]])).toBe("hold");
});

test("a hold whose timer frame came late is still a hold: the first answer is a big move after the hold time", () => {
  expect(run(press(), [[180, 50, GESTURE.holdMs + 170]])).toBe("hold");
  expect(run(press(true), [[100, -40, GESTURE.holdMs + 10]])).toBe("hold"); // not a flick either
});

test("moving sideways before the hold time picks the card up to rearrange", () => {
  expect(run(press(), [[103, 50, 30], [112, 51, 60]])).toBe("hold");
  expect(run(press(true), [[90, 52, 60]])).toBe("hold");
});

test("moving up from a selected card flicks; from an unselected card it rearranges (a sloppy thumb never plays)", () => {
  expect(run(press(true), [[102, 40, 50]])).toBe("flick");
  expect(run(press(false), [[102, 40, 50]])).toBe("hold");
  expect(run(press(true), [[102, 62, 50]])).toBe("hold"); // down is never a flick
  expect(run(press(true), [[112, 42, 50]])).toBe("hold"); // more sideways than up
});

test("Flick to play off: an upward move rearranges", () => {
  expect(run(press(true), [[102, 40, 50]], { ...ON, flick: false })).toBe("hold");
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
