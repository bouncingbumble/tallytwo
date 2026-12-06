/** The daily book follows a real GameStore: written at the deal, updated at each score, persisted. */
import { expect, test } from "vitest";
import { silentAudio } from "../audio/port";
import { chooseMove, getPersonality } from "../ai";
import { DEFAULT_RULES } from "../engine/rules";
import { publicView } from "../engine/state";
import { memoryStorage } from "../settings/storage";
import { manualClock } from "./clock";
import { DAILY_KEY, dailySeed, parseBook } from "./daily";
import { DailyStore } from "./dailyStore";
import { HUMAN } from "./selectors";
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

test("onFinish hears a real day once, when its last round is scored; not a practice day", async () => {
  const noon = new Date(2026, 10, 29, 12).getTime();
  const daily = new DailyStore(memoryStorage(), () => noon);
  await daily.hydrate();
  const game = new GameStore({ audio: silentAudio, clock: manualClock(), random: () => 0.5 });
  const heard: string[] = [];
  daily.follow(game, (r) => heard.push(`${r.day} ${r.rounds} ${r.done}`));
  const playDaily = (day: string, practice: boolean) => {
    game.act({ type: "NEW_MATCH", seed: dailySeed(day, 1), rules: DEFAULT_RULES, daily: day, practice });
    for (let round = 1; round <= 3; round++) {
      while (game.game!.phase === "playing") {
        const g = game.game!;
        if (g.turn !== HUMAN) game.actAi(g.turn, "easy");
        else {
          // the player plays as a Greenhorn would
          const move = chooseMove(publicView(g, HUMAN), g.players[HUMAN].hand, getPersonality(g.players[1].personality), g.rules, () => 0.5, "easy");
          game.act(move ? { type: "PLAY", player: HUMAN, cards: move.cards.slice() } : { type: "PASS", player: HUMAN });
        }
      }
      game.act({ type: "SCORE_ROUND" });
      if (round < 3) game.act({ type: "NEXT_ROUND", seed: dailySeed(day, round + 1) });
    }
    game.act({ type: "QUIT" });
  };
  playDaily("2026-11-20", true);
  expect(heard).toEqual([]);
  playDaily("2026-11-29", false);
  expect(heard).toEqual(["2026-11-29 3 true"]);
});
