/**
 * The app's reducer wraps the engine's. game === null is the title screen. App-level actions
 * (NEW_MATCH, NEXT_ROUND, SCORE_ROUND, QUIT, SET_RULES) get no-op guards because a button can be
 * double-tapped and must not act twice; PLAY/PASS stay loud — they are gated by
 * legalMoves() and canPass(), so an engine throw there is a real bug and tryReduce() turns it
 * into a CrashReport with everything needed to replay it.
 */
import { classify } from "../engine/combos";
import { type Action, DEFAULT_SEATS, type Seat, deal, reduce } from "../engine/reducer";
import type { RuleConfig } from "../engine/rules";
import type { GameState } from "../engine/state";
import { clearPartitionCache } from "../ai/partition";
import { DAILY_ROUNDS, DAILY_RULES } from "./daily";
import { type GameLog, gameLog } from "./selectors";

export interface AppState {
  game: GameState | null;
  /** Bumps on every deal; keys the deal animation. */
  dealId: number;
  /** The day of the daily challenge being played ("2026-11-29"), or null for a regular match. */
  daily: string | null;
  /** A past day played from the archive: recorded apart, never in the daily record. */
  practice: boolean;
}

export const INITIAL: AppState = { game: null, dealId: 0, daily: null, practice: false };

/**
 * NEW_MATCH with `daily` deals that day's challenge: DAILY_ROUNDS rounds under DAILY_RULES,
 * whatever `rules` says bar the table's suit order (only the faces change, so the game is the
 * same for everyone); `practice` marks a past day played from the archive. `seats` (a regular
 * match only) puts the General Store's foes in their chairs.
 */
export type AppAction = Action | { type: "NEW_MATCH"; seed: number; rules: RuleConfig; daily?: string; practice?: boolean; seats?: readonly Seat[] } | { type: "QUIT" } | { type: "SET_RULES"; rules: RuleConfig };

const sameRules = (a: RuleConfig, b: RuleConfig): boolean => (Object.keys(a) as (keyof RuleConfig)[]).every((k) => a[k] === b[k]);

/**
 * Settings apply to the game in progress, not only the next one, bar the suit order and the match
 * length, which keep what was dealt (a hand's suits must not change under it). The combo on the table was
 * keyed under the previous rules, so it is re-classified under the new ones; a play the new
 * rules no longer recognise (a wrap-around straight with wrapping turned off) stays as it was,
 * and is still beaten by any higher straight.
 */
export function applyRules(g: GameState, given: RuleConfig): GameState {
  const rules = { ...given, table: g.rules.table, rounds: g.rules.rounds };
  if (sameRules(g.rules, rules)) return g;
  const lastPlay = g.lastPlay ? (classify(g.lastPlay.cards, rules) ?? g.lastPlay) : null;
  return { ...g, rules, lastPlay };
}

export function appReduce(s: AppState, a: AppAction): AppState {
  switch (a.type) {
    case "NEW_MATCH":
      clearPartitionCache();
      if (a.daily) {
        const rules = { ...DAILY_RULES, table: a.rules.table };
        return { game: deal(a.seed, rules, DEFAULT_SEATS, 1, [0, 0, 0, 0], DAILY_ROUNDS), dealId: s.dealId + 1, daily: a.daily, practice: !!a.practice };
      }
      return { game: deal(a.seed, a.rules, a.seats ?? DEFAULT_SEATS, 1, [0, 0, 0, 0], a.rules.rounds), dealId: s.dealId + 1, daily: null, practice: false };
    case "QUIT":
      return { game: null, dealId: s.dealId, daily: null, practice: false };
    case "SET_RULES": {
      // the daily challenge is the same for everyone: its rules never change mid-match
      if (!s.game || s.daily) return s;
      const game = applyRules(s.game, a.rules);
      return game === s.game ? s : { ...s, game };
    }
    case "DEAL":
      return s; // the app deals through NEW_MATCH; the engine's DEAL has no phase guard
    case "NEXT_ROUND":
      if (!s.game || s.game.phase !== "scored") return s;
      return { ...s, game: reduce(s.game, a), dealId: s.dealId + 1 };
    case "SCORE_ROUND":
      if (!s.game || s.game.phase !== "roundover") return s;
      return { ...s, game: reduce(s.game, a) };
    default:
      if (!s.game) return s;
      return { ...s, game: reduce(s.game, a) };
  }
}

export type CrashReport = { error: Error; action: AppAction } & GameLog;

/** The ONE place an engine throw is caught. Pure, so it is unit-tested directly. */
export function tryReduce(s: AppState, a: AppAction): { next: AppState; crash?: undefined } | { next?: undefined; crash: CrashReport } {
  try {
    return { next: appReduce(s, a) };
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e));
    // reduce() is only reached with a game, so s.game is non-null here
    return { crash: { error, action: a, ...gameLog(s.game!) } };
  }
}

/** The log as the crash screen and the menu copy it: JSON, replayable with replayLog(). */
export const serializeLog = (log: GameLog): string =>
  JSON.stringify({ seed: log.seed, rules: log.rules, round: log.round, leader: log.leader, totals: log.totals, history: log.history, final: log.final }, null, 2);
