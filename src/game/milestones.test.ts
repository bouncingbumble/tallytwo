import { expect, test } from "vitest";
import { ACHIEVEMENTS, DAILY_LEADERBOARD, dailyMilestones, matchMilestones } from "./milestones";

const stats = { played: 1, streak: 1, best: 5, average: 5, wins: 0 };
const result = { day: "2026-12-12", rounds: 3, total: -4, place: 3, done: true, scores: [1, -2, -3] };

test("matchMilestones: a win earns achievements and a review prompt; a loss earns nothing", () => {
  expect(matchMilestones(false, "hard")).toEqual({ achievements: [], leaderboard: null, review: false });
  expect(matchMilestones(true, "medium")).toEqual({ achievements: [ACHIEVEMENTS.matchWon], leaderboard: null, review: true });
  expect(matchMilestones(true, "hard").achievements).toEqual([ACHIEVEMENTS.matchWon, ACHIEVEMENTS.cardSharp]);
});

test("dailyMilestones: the score goes to the leaderboard, even a negative one", () => {
  expect(dailyMilestones(result, stats)).toEqual({ achievements: [ACHIEVEMENTS.dailyPlayed], leaderboard: { id: DAILY_LEADERBOARD, score: -4 }, review: false });
});

test("dailyMilestones: first place, a week's streak, and the third daily", () => {
  const won = dailyMilestones({ ...result, place: 1 }, { ...stats, streak: 7, played: 9 });
  expect(won.achievements).toEqual([ACHIEVEMENTS.dailyPlayed, ACHIEVEMENTS.dailyWon, ACHIEVEMENTS.dailyStreak7]);
  expect(won.review).toBe(true);
  expect(dailyMilestones(result, { ...stats, played: 3 }).review).toBe(true);
  expect(dailyMilestones(result, { ...stats, played: 4 }).review).toBe(false);
});
