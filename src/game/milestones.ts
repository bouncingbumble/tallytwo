/**
 * What a finished match or daily challenge means outside the game: Game Center achievements, the
 * daily leaderboard's score, and whether this is a happy moment to ask for an App Store rating.
 * PURE; main.ts sends the result to the host (platform/bridge.ts sendMilestones). The ids must
 * match App Store Connect (docs/LAUNCH_PLAN.md).
 */
import type { Difficulty } from "../ai/choose";
import type { DailyResult, DailyStats } from "./daily";

export const DAILY_LEADERBOARD = "tallytwo.daily";

export const ACHIEVEMENTS = {
  matchWon: "tallytwo.match.won",
  cardSharp: "tallytwo.match.cardsharp",
  dailyPlayed: "tallytwo.daily.played",
  dailyWon: "tallytwo.daily.won",
  dailyStreak7: "tallytwo.daily.streak7",
} as const;

export interface Milestones {
  achievements: string[];
  leaderboard: { id: string; score: number } | null;
  /** Ask for a rating now (Apple shows it at most three times a year). */
  review: boolean;
}

/** A regular match (not a daily) has ended. */
export function matchMilestones(won: boolean, difficulty: Difficulty): Milestones {
  const achievements: string[] = [];
  if (won) achievements.push(ACHIEVEMENTS.matchWon);
  if (won && difficulty === "hard") achievements.push(ACHIEVEMENTS.cardSharp);
  return { achievements, leaderboard: null, review: won };
}

/** Today's daily challenge has just been finished; `stats` already counts it. */
export function dailyMilestones(r: DailyResult, stats: DailyStats): Milestones {
  const achievements: string[] = [ACHIEVEMENTS.dailyPlayed];
  if (r.place === 1) achievements.push(ACHIEVEMENTS.dailyWon);
  if (stats.streak >= 7) achievements.push(ACHIEVEMENTS.dailyStreak7);
  return { achievements, leaderboard: { id: DAILY_LEADERBOARD, score: r.total }, review: r.place === 1 || stats.played === 3 };
}
