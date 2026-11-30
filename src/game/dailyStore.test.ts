/** The daily book follows a real GameStore: written at the deal, updated at each score, persisted. */
import { expect, test } from "vitest";
import { silentAudio } from "../audio/port";
import { DEFAULT_RULES } from "../engine/rules";
import { memoryStorage } from "../settings/storage";
import { manualClock } from "./clock";
import { DAILY_KEY, dailySeed, parseBook } from "./daily";
import { DailyStore } from "./dailyStore";
import { GameStore } from "./store";

test("a daily match is recorded under its day as soon as it is dealt, and saved; a regular match is not", async () => {
  const storage = memoryStorage();
  const noon = new Date(2026, 10, 29, 12).getTime();
  const daily = new DailyStore(storage, () => noon);
  await daily.hydrate();
  const game = new GameStore({ audio: silentAudio, clock: manualClock(), random: () => 0.5 });
  daily.follow(game);

  game.act({ type: "NEW_MATCH", seed: 5, rules: DEFAULT_RULES });
  expect(daily.todays).toBeNull();

  game.act({ type: "QUIT" });
  game.act({ type: "NEW_MATCH", seed: dailySeed("2026-11-29", 1), rules: DEFAULT_RULES, daily: "2026-11-29" });
  expect(daily.todays).toEqual({ day: "2026-11-29", rounds: 0, total: 0, place: null, done: false, scores: [] });
  expect(parseBook(storage.data.get(DAILY_KEY)).results["2026-11-29"]).toBeDefined();
  expect(daily.stats().played).toBe(1);
  expect(daily.stats().streak).toBe(1);
});

test("hydrate reads what was saved, and survives an unreadable store", async () => {
  const noon = new Date(2026, 10, 29, 12).getTime();
  const saved = JSON.stringify({ results: { "2026-11-28": { rounds: 3, total: 14, place: 1, done: true } } });
  const d = new DailyStore(memoryStorage({ [DAILY_KEY]: saved }), () => noon);
  await d.hydrate();
  expect(d.loaded).toBe(true);
  expect(d.best()).toEqual([{ day: "2026-11-28", rounds: 3, total: 14, place: 1, done: true, scores: [] }]);
  expect(d.stats().streak).toBe(1);
  const broken = new DailyStore({ get: () => Promise.reject(new Error("no")), set: () => Promise.resolve() }, () => noon);
  await broken.hydrate();
  expect(broken.loaded).toBe(true);
  expect(broken.stats().played).toBe(0);
});

test("a practice game from the archive is kept apart from the record", async () => {
  const noon = new Date(2026, 10, 29, 12).getTime();
  const daily = new DailyStore(memoryStorage(), () => noon);
  await daily.hydrate();
  const game = new GameStore({ audio: silentAudio, clock: manualClock(), random: () => 0.5 });
  daily.follow(game);
  game.act({ type: "NEW_MATCH", seed: dailySeed("2026-11-20", 1), rules: DEFAULT_RULES, daily: "2026-11-20", practice: true });
  expect(daily.practiced("2026-11-20")).toMatchObject({ rounds: 0, done: false });
  expect(daily.book.results).toEqual({});
  expect(daily.stats().played).toBe(0);
});

test("the record without the full game covers the last week", async () => {
  const noon = new Date(2026, 10, 29, 12).getTime();
  const r = (total: number) => ({ rounds: 3, total, place: 2, done: true });
  const saved = JSON.stringify({ results: { "2026-11-01": r(40), "2026-11-25": r(5) } });
  const d = new DailyStore(memoryStorage({ [DAILY_KEY]: saved }), () => noon);
  await d.hydrate();
  expect(d.stats().played).toBe(2);
  expect(d.stats(7).played).toBe(1);
  expect(d.best(10, 7).map((x) => x.total)).toEqual([5]);
  expect(d.best(10).map((x) => x.total)).toEqual([40, 5]);
});
