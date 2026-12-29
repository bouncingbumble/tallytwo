import { expect, test } from "vitest";
import { cancelEdit, cycleTwos, editRound, entryScore, extraCards, isComplete, isOver, keyCards, type Match, newMatch, parse, ROUNDS, serialize, setSeats, shareText, standings, totals, writeRound } from "./match";

const NAMES = ["Ann", "Bo", "", "Di"];
const start = (deuces = false): Match => ({ ...newMatch(NAMES, deuces), setup: false });
const key = (m: Match, ...cards: number[]): Match => cards.reduce(keyCards, m);

test("a round scores as the game does: 1 a card, doubled at ten, tripled at thirteen, winner takes the pot", () => {
  const m = key(start(), 0, 9, 10, 13);
  expect(m.active).toBeNull();
  expect(entryScore(m, m.draft)).toEqual([68, -9, -20, -39]);
});

test("the last seat went out once everyone else holds cards", () => {
  const m = key(start(), 3, 4, 5);
  expect(m.draft.cards).toEqual([3, 4, 5, 0]);
  expect(isComplete(m.draft)).toBe(true);
});

test("only one player goes out: a second Out takes it from the first, whose hand is asked for again", () => {
  const m = key(start(), 0, 0);
  expect(m.draft.cards).toEqual([null, 0, null, null]);
  expect(m.active).toBe(2);
  expect(key(m, 1, 2).active).toBe(0);
});

test("a round with nobody out cannot be written", () => {
  const m = keyCards({ ...key(start(), 0, 1, 2, 3), active: 0 }, 5);
  expect(m.draft.cards).toEqual([5, 1, 2, 3]);
  expect(entryScore(m, m.draft)).toBeNull();
  expect(writeRound(m)).toBe(m);
});

test("deuces double the pay when the rule is on, up to the hand and the four in the deck", () => {
  let m = key(start(true), 0, 2, 3, 4);
  m = cycleTwos(cycleTwos(m, 1), 1);
  expect(entryScore(m, m.draft)).toEqual([15, -8, -3, -4]);
  expect(cycleTwos(m, 1).draft.twos[1]).toBe(0);
  m = cycleTwos(cycleTwos(m, 3), 3);
  expect(cycleTwos(m, 2).draft.twos).toEqual([0, 2, 0, 2]);
  // fewer cards than 2s: the 2s follow
  expect(keyCards({ ...m, active: 1 }, 1).draft.twos[1]).toBe(1);
  expect(entryScore({ ...m, deucesDouble: false }, m.draft)).toEqual([9, -2, -3, -4]);
});

test("eight rounds make a match; tallies always sum to zero; no ninth round", () => {
  let m = start();
  for (let i = 0; i < ROUNDS; i++) {
    expect(isOver(m)).toBe(false);
    m = writeRound(key(m, 0, 1, 2, 3));
  }
  expect(isOver(m)).toBe(true);
  expect(totals(m)).toEqual([48, -8, -16, -24]);
  expect(writeRound(key(m, 0, 1, 2, 3)).rounds).toHaveLength(ROUNDS);
  expect(shareText(m)).toContain("3. Player 3 −16");
});

test("a written round can be corrected, or left alone", () => {
  const m = writeRound(key(writeRound(key(start(), 0, 1, 2, 3)), 1, 0, 1, 1));
  const fixing = editRound(m, 0);
  expect(cancelEdit(fixing).rounds).toEqual(m.rounds);
  const fixed = writeRound(keyCards({ ...fixing, active: 3 }, 13));
  expect(fixed.rounds).toHaveLength(2);
  expect(fixed.editing).toBeNull();
  expect(totals(fixed)).toEqual([41, 2, -3, -40]);
});

test("equal tallies share a place", () => {
  const m = writeRound(key(start(), 0, 2, 2, 5));
  expect(standings(m).map((s) => s.place)).toEqual([1, 2, 2, 4]);
});

test("seats change only before the first round", () => {
  expect(setSeats(start(), 3).names).toEqual(["Ann", "Bo", ""]);
  expect(setSeats(start(), 7).names).toHaveLength(4);
  const m = writeRound(key(start(), 0, 1, 2, 3));
  expect(setSeats(m, 3)).toBe(m);
});

test("six play with 52 + 26 cards, thirteen each, and up to eight 2s about", () => {
  expect([2, 4, 5, 6].map(extraCards)).toEqual([0, 0, 13, 26]);
  let m = key(setSeats(start(true), 6), 0, 5, 10, 13, 1, 2);
  expect(entryScore(m, m.draft)).toEqual([67, -5, -20, -39, -1, -2]);
  for (let i = 0; i < 5; i++) m = cycleTwos(m, 1);
  expect(m.draft.twos[1]).toBe(5);
  for (let i = 0; i < 4; i++) m = cycleTwos(m, 2);
  expect(m.draft.twos[2]).toBe(0); // only three were left to hold
  expect(parse(serialize(m))).toEqual(m);
});

test("a match survives being saved; garbage does not come back", () => {
  const m = key(writeRound(key(start(true), 0, 1, 2, 3)), 4);
  expect(parse(serialize(m))).toEqual(m);
  for (const bad of [null, "", "{", "null", "{}", serialize({ ...m, names: ["one"] }), serialize({ ...m, editing: 7 })]) expect(parse(bad)).toBeNull();
});
