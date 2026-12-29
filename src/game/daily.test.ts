/** The daily challenge: its seeds, its days, and the book of results kept on the device. */
import { expect, test } from "vitest";
import { deal } from "../engine/reducer";
import { DEFAULT_RULES } from "../engine/rules";
import type { GameState } from "../engine/state";
import { DAILY_ROUNDS, EMPTY_BOOK, archiveDays, dailyNumber, shareText, bestDays, dailySeed, dailyStats, dayBefore, dayOf, parseBook, placeOf, recentBook, recordDaily, serializeBook } from "./daily";

test("dayOf / dayBefore: the local calendar day, across month and year ends", () => {
  expect(dayOf(new Date(2026, 10, 29, 23, 59).getTime())).toBe("2026-11-29");
  expect(dayOf(new Date(2026, 10, 30, 0, 1).getTime())).toBe("2026-11-30");
  expect(dayBefore("2026-03-01")).toBe("2026-02-28");
  expect(dayBefore("2024-03-01")).toBe("2024-02-29");
  expect(dayBefore("2027-01-01")).toBe("2026-12-31");
});

test("dailySeed: the same for everyone on a day, different per round and per day", () => {
  expect(dailySeed("2026-11-29", 1)).toBe(dailySeed("2026-11-29", 1));
  const seeds = new Set([1, 2, 3].flatMap((r) => ["2026-11-29", "2026-11-30"].map((d) => dailySeed(d, r))));
  expect(seeds.size).toBe(6);
  for (const s of seeds) expect(Number.isInteger(s) && s >= 0 && s < 2 ** 32).toBe(true);
});

const at = (round: number, phase: GameState["phase"], totals: number[]): GameState => ({ ...deal(1, DEFAULT_RULES, undefined, round, totals, DAILY_ROUNDS), phase });

test("recordDaily: written when dealt, updated per round, finished with the place, never overwritten", () => {
  const day = "2026-11-29";
  let b = recordDaily(EMPTY_BOOK, day, at(1, "playing", [0, 0, 0, 0]));
  expect(b.results[day]).toEqual({ day, rounds: 0, total: 0, place: null, done: false, scores: [] });
  expect(recordDaily(b, day, at(1, "playing", [0, 0, 0, 0]))).toBe(b); // nothing new: the same book
  b = recordDaily(b, day, at(1, "scored", [7, -3, -2, -2]));
  expect(b.results[day]).toMatchObject({ rounds: 1, total: 7, done: false });
  b = recordDaily(b, day, at(2, "scored", [3, 20, -10, -13]));
  b = recordDaily(b, day, at(3, "scored", [12, 20, -10, -22]));
  expect(b.results[day]).toEqual({ day, rounds: 3, total: 12, place: 2, done: true, scores: [7, -4, 9] });
  // a finished day stays as it was
  expect(recordDaily(b, day, at(1, "playing", [0, 0, 0, 0]))).toBe(b);
  expect(recordDaily(b, day, null)).toBe(b);
});

test("placeOf: one plus the seats strictly ahead (a tie shares the place)", () => {
  expect(placeOf([10, 3, 2, -15])).toBe(1);
  expect(placeOf([3, 10, 3, -16])).toBe(2);
  expect(placeOf([-20, 10, 5, 5])).toBe(4);
});

test("dailyStats / bestDays: streak to today or yesterday, best and average of finished days, the board", () => {
  const r = (day: string, total: number, done = true, place: number | null = done ? 2 : null) => ({ day, rounds: done ? 3 : 1, total, place, done, scores: [] as number[] });
  const book = {
    practice: {},
    results: {
      "2026-11-25": r("2026-11-25", 5),
      "2026-11-27": { ...r("2026-11-27", 30), place: 1 },
      "2026-11-28": r("2026-11-28", -4),
      "2026-11-29": r("2026-11-29", 0, false),
    },
  };
  const s = dailyStats(book, "2026-11-29");
  expect(s).toEqual({ played: 4, streak: 3, best: 30, average: 10.3, wins: 1 });
  // today not played yet: the streak still counts up to yesterday
  expect(dailyStats({ results: { "2026-11-28": book.results["2026-11-28"] }, practice: {} }, "2026-11-29").streak).toBe(1);
  expect(dailyStats(EMPTY_BOOK, "2026-11-29")).toEqual({ played: 0, streak: 0, best: null, average: null, wins: 0 });
  expect(bestDays(book).map((d) => d.day)).toEqual(["2026-11-27", "2026-11-25", "2026-11-28"]);
});

test("parseBook: round-trips, and drops anything malformed without throwing", () => {
  const b = recordDaily(EMPTY_BOOK, "2026-11-29", at(3, "scored", [9, 1, 0, -10]));
  expect(parseBook(serializeBook(b))).toEqual(b);
  expect(parseBook(null)).toEqual(EMPTY_BOOK);
  expect(parseBook("{not json")).toEqual(EMPTY_BOOK);
  expect(parseBook(JSON.stringify({ results: { nope: {}, "2026-11-29": { rounds: 9, total: "x", place: 7, done: true } } }))).toEqual({
    results: { "2026-11-29": { day: "2026-11-29", rounds: 3, total: 0, place: null, done: true, scores: [] } },
    practice: {},
  });
});

test("practice at a past day is kept apart: latest go only, never in the record or the board", () => {
  const day = "2026-11-20";
  let b = recordDaily(EMPTY_BOOK, day, at(3, "scored", [25, 0, -10, -15]), true);
  expect(b.practice[day]).toMatchObject({ day, rounds: 3, total: 25, place: 1, done: true });
  expect(b.results).toEqual({});
  expect(dailyStats(b, "2026-11-29").played).toBe(0);
  expect(bestDays(b)).toEqual([]);
  // another go replaces it
  b = recordDaily(b, day, at(1, "playing", [0, 0, 0, 0]), true);
  expect(b.practice[day]).toMatchObject({ rounds: 0, done: false });
  expect(parseBook(serializeBook(b))).toEqual(b);
});

test("archiveDays / recentBook: the 30 days before today, and the record cut to the last week", () => {
  const days = archiveDays("2026-11-29");
  expect(days.length).toBe(30);
  expect(days[0]).toBe("2026-11-28");
  expect(days[29]).toBe("2026-10-30");
  const r = (day: string, total: number) => ({ day, rounds: 3, total, place: 2, done: true, scores: [] as number[] });
  const book = { results: { "2026-11-01": r("2026-11-01", 40), "2026-11-23": r("2026-11-23", 5), "2026-11-29": r("2026-11-29", 3) }, practice: {} };
  expect(Object.keys(recentBook(book, "2026-11-29", 7).results)).toEqual(["2026-11-23", "2026-11-29"]);
  expect(bestDays(recentBook(book, "2026-11-29", 7)).map((d) => d.total)).toEqual([5, 3]);
});

test("shareText: a bar a round, then the place and the score, as plain emoji text", () => {
  const r = { day: "2026-11-30", rounds: 3, total: 28, place: 1, done: true, scores: [12, -2, 18] };
  expect(shareText({ ...r, day: "2026-12-12" })).toBe(["🤠 Tally Two Daily #12", "", "🟩🟩🟩🟩 +12", "🟥 −2", "🟩🟩🟩🟩🟩🟩 +18", "", "🥇 1st  💰 +28"].join("\n"));
  // a losing day: a long red bar, capped at eight squares, and the cactus for last
  const bad = shareText({ ...r, total: -40, place: 4, scores: [-39, 0, -1] });
  expect(bad).toContain("🟥🟥🟥🟥🟥🟥🟥🟥 −39");
  expect(bad).toMatch(/🌵 4th {2}💰 −40$/);
  expect(bad).not.toContain("http");
});

test("dailyNumber: counted from 2026-12-01, across month and year ends", () => {
  expect(dailyNumber("2026-12-01")).toBe(1);
  expect(dailyNumber("2027-01-01")).toBe(32);
  expect(dailyNumber("2027-03-01")).toBe(91);
});
