/** A match closed mid-game comes back in a fresh store, exactly where it was. */
import { expect, test } from "vitest";
import { silentAudio } from "../audio/port";
import { DEFAULT_RULES } from "../engine/rules";
import { memoryStorage } from "../settings/storage";
import { manualClock } from "./clock";
import { MATCH_KEY, keepMatch, parseMatch } from "./matchSave";
import { legalFor } from "./selectors";
import { GameStore } from "./store";

const newStore = () => new GameStore({ audio: silentAudio, clock: manualClock(), random: () => 0.5 });

test("a match in progress is saved on every change and resumed by the next launch", async () => {
  const storage = memoryStorage();
  const first = newStore();
  await keepMatch(first, storage);
  first.act({ type: "NEW_MATCH", seed: 3, rules: DEFAULT_RULES });
  // seed 3 deals the player the 3♦, so the round opens on their turn
  first.act({ type: "PLAY", player: 0, cards: legalFor(first.game)[0].cards });
  const saved = first.game!;
  expect(saved.history).toHaveLength(1);
  expect(storage.data.get(MATCH_KEY)).toBeTruthy();

  const second = newStore();
  await keepMatch(second, storage);
  expect(second.game).toEqual(saved);
  expect(second.aiRngState).toBe(first.aiRngState);
  expect(second.state.dealId).toBeGreaterThan(0);

  second.act({ type: "QUIT" });
  expect(storage.data.get(MATCH_KEY)).toBe("");
  const third = newStore();
  await keepMatch(third, storage);
  expect(third.game).toBeNull();
});

test("a match started before the save is read is not replaced by it", async () => {
  const storage = memoryStorage();
  const old = newStore();
  await keepMatch(old, storage);
  old.act({ type: "NEW_MATCH", seed: 1, rules: DEFAULT_RULES });

  const next = newStore();
  const resuming = keepMatch(next, storage);
  next.act({ type: "NEW_MATCH", seed: 2, rules: DEFAULT_RULES });
  await resuming;
  expect(next.game!.seed).toBe(2);
});

test("nothing, garbage or another shape is no saved match", () => {
  expect(parseMatch(null)).toBeNull();
  expect(parseMatch("")).toBeNull();
  expect(parseMatch("{not json")).toBeNull();
  expect(parseMatch(JSON.stringify({ v: 2, game: {}, daily: null, practice: false, aiRngState: 1 }))).toBeNull();
  expect(parseMatch(JSON.stringify({ v: 1, game: { phase: "playing" }, daily: null, practice: false, aiRngState: 1 }))).toBeNull();
});
