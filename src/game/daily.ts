/**
 * The daily challenge: three rounds dealt from the day's date, the same for every player, against
 * Regular opponents under the standard rules, one attempt a day. And the book of results it keeps
 * on this device — today's score, the best days, the streak — read and written as one JSON blob
 * through the same StoragePort as the settings (main.ts). PURE: the day comes in as a string.
 *
 * The seeds depend only on the day and the round, so a shared leaderboard can be added later
 * without changing a deal: every player's day N round R is the same cards.
 */
import type { Difficulty } from "../ai/choose";
import { DEFAULT_RULES, type RuleConfig } from "../engine/rules";
import type { GameState } from "../engine/state";
import { COPY } from "./copy";
import { newSeed } from "./seeds";

export const DAILY_ROUNDS = 3;
/** Regular: the same opponents for everyone, whatever the player's own setting. */
export const DAILY_DIFFICULTY: Difficulty = "medium";
export const DAILY_RULES: RuleConfig = DEFAULT_RULES;
/** The book's storage key. */
export const DAILY_KEY = "tallytwo.daily";
/** How many days the book keeps. */
const KEEP_DAYS = 400;

/** "2026-11-29": the player's own calendar day (local time), so a new challenge arrives at their midnight. */
export function dayOf(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The day before `day` ("2026-03-01" -> "2026-02-28"). */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d - 1, 12).getTime());
}

/** The deal for round `round` (1-3) of `day`'s challenge: FNV-1a over "tallytwo-daily:<day>:<round>". */
export function dailySeed(day: string, round: number): number {
  let h = 0x811c9dc5;
  for (const ch of `tallytwo-daily:${day}:${round}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The seed for round `round` of the match being played: the day's for a daily challenge, else a fresh one. */
export const seedFor = (daily: string | null, round: number): number => (daily ? dailySeed(daily, round) : newSeed(round));

/** One day's attempt. Written when it starts, so quitting (or closing the app) still uses up the day. */
export interface DailyResult {
  day: string;
  /** Rounds scored so far (DAILY_ROUNDS once finished). */
  rounds: number;
  /** The player's tally after those rounds: the score. */
  total: number;
  /** 1-4 among the table at the end; null until the last round is scored. */
  place: number | null;
  done: boolean;
  /** The player's score in each round scored so far (what the share text draws). */
  scores: number[];
}

export interface DailyBook {
  /** The real attempt at each day's challenge, on that day: these make the record and the board. */
  results: Record<string, DailyResult>;
  /** Past days played later from the archive: the latest go at each, never counted in the record. */
  practice: Record<string, DailyResult>;
}

export const EMPTY_BOOK: DailyBook = { results: {}, practice: {} };

/** How many past days the archive offers. */
export const ARCHIVE_DAYS = 30;

/** The archive's days: the `n` days before `today`, newest first. */
export function archiveDays(today: string, n = ARCHIVE_DAYS): string[] {
  const out: string[] = [];
  let d = today;
  for (let i = 0; i < n; i++) out.push((d = dayBefore(d)));
  return out;
}

/** The book cut to the last `days` days (today included) of real results: the record without the full game. */
export function recentBook(book: DailyBook, today: string, days: number): DailyBook {
  let first = today;
  for (let i = 1; i < days; i++) first = dayBefore(first);
  const results: Record<string, DailyResult> = {};
  for (const [d, r] of Object.entries(book.results)) if (d >= first && d <= today) results[d] = r;
  return { results, practice: book.practice };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A stored blob, kept field by field; anything malformed is dropped. Never throws. */
export function parseBook(raw: string | null | undefined): DailyBook {
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  const read = (src: unknown): Record<string, DailyResult> => {
    const out: Record<string, DailyResult> = {};
    for (const [day, r] of Object.entries(isObj(src) ? src : {})) {
      if (!DAY.test(day) || !isObj(r)) continue;
      const rounds = typeof r.rounds === "number" && Number.isInteger(r.rounds) ? Math.max(0, Math.min(DAILY_ROUNDS, r.rounds)) : 0;
      const total = typeof r.total === "number" && Number.isFinite(r.total) ? Math.round(r.total) : 0;
      const place = typeof r.place === "number" && r.place >= 1 && r.place <= 4 ? Math.round(r.place) : null;
      const scores = Array.isArray(r.scores) ? r.scores.filter((n): n is number => typeof n === "number" && Number.isFinite(n)).slice(0, DAILY_ROUNDS) : [];
      out[day] = { day, rounds, total, place, done: r.done === true, scores };
    }
    return out;
  };
  const root = isObj(data) ? data : {};
  return { results: read(root.results), practice: read(root.practice) };
}

export const serializeBook = (b: DailyBook): string => JSON.stringify(b);

/** The player's place at the table by tally: 1 + how many seats are strictly ahead. */
export const placeOf = (totals: readonly number[], seat = 0): number => 1 + totals.filter((t) => t > totals[seat]).length;

/**
 * The book after the game moved on, for a daily match on `day`: the attempt is written as soon
 * as it is dealt, updated as each round is scored, and finished with the place after the last
 * one. A finished day is never overwritten. A practice go at a past day (the archive) is kept
 * apart, latest go only, and never touches the record. The same book back when nothing changed.
 */
export function recordDaily(book: DailyBook, day: string, g: GameState | null, practice = false): DailyBook {
  if (!g) return book;
  const shelf = practice ? book.practice : book.results;
  const old = shelf[day];
  if (old?.done && !practice) return book;
  const rounds = g.phase === "scored" ? g.round : g.round - 1;
  const done = g.phase === "scored" && g.round >= DAILY_ROUNDS;
  // each round's score, appended as it is scored (a fresh go starts empty)
  const scores = rounds === 0 ? [] : old && rounds === old.rounds + 1 ? [...old.scores, g.totals[0] - old.total] : (old?.scores ?? []);
  const next: DailyResult = { day, rounds, total: g.totals[0], place: done ? placeOf(g.totals) : null, done, scores };
  if (old && old.rounds === next.rounds && old.total === next.total && old.done === next.done) return book;
  return practice ? { ...book, practice: { ...book.practice, [day]: next } } : trim({ ...book, results: { ...book.results, [day]: next } });
}

/** Keep the most recent KEEP_DAYS days. */
function trim(b: DailyBook): DailyBook {
  const days = Object.keys(b.results).sort();
  if (days.length <= KEEP_DAYS) return b;
  const results: Record<string, DailyResult> = {};
  for (const d of days.slice(-KEEP_DAYS)) results[d] = b.results[d];
  return { ...b, results };
}

export interface DailyStats {
  played: number;
  /** Consecutive days played, ending today (or yesterday, if today is still to play). */
  streak: number;
  best: number | null;
  average: number | null;
  wins: number;
}

export function dailyStats(book: DailyBook, today: string): DailyStats {
  const all = Object.values(book.results);
  const scored = all.filter((r) => r.done);
  let streak = 0;
  let d = book.results[today] ? today : dayBefore(today);
  while (book.results[d]) {
    streak++;
    d = dayBefore(d);
  }
  return {
    played: all.length,
    streak,
    best: scored.length ? Math.max(...scored.map((r) => r.total)) : null,
    average: scored.length ? Math.round((scored.reduce((s, r) => s + r.total, 0) / scored.length) * 10) / 10 : null,
    wins: scored.filter((r) => r.place === 1).length,
  };
}

/** The leaderboard: finished days, highest score first (a tie: the earlier day first), at most `n`. */
export function bestDays(book: DailyBook, n = 10): DailyResult[] {
  return Object.values(book.results)
    .filter((r) => r.done)
    .sort((a, b) => b.total - a.total || a.day.localeCompare(b.day))
    .slice(0, n);
}

const MEDALS = ["🥇", "🥈", "🥉", "🌵"];
/** A bar square is worth this many points (at least one square, at most BAR_MAX). */
const BAR_STEP = 3;
const BAR_MAX = 8;

const signedNum = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** Where a shared result sends people: public/get.html picks the App Store, Google Play or the web game for whoever taps it. */
export const STORE_URL = "https://bouncingbumble.github.io/tallytwo/get";

/** The challenge's number, counted like Wordle's: 2026-12-01 is #1. */
export function dailyNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 1)) / 86_400_000) + 1;
}

/**
 * A finished daily as text to paste into a message: one bar a round (green squares for a round
 * won, red for a round lost, longer for more points), then the place and the score. Emoji and
 * plain text only, so it reads the same in any messaging app, and the link to the app:
 *
 *     🤠 Tally Two Daily #12
 *
 *     🟩🟩🟩🟩 +12
 *     🟥 −2
 *     🟩🟩🟩🟩🟩🟩 +18
 *
 *     🥇 1st  💰 +46
 *
 *     https://bouncingbumble.github.io/tallytwo/get
 */
export function shareText(r: DailyResult): string {
  const lines = [`${COPY.share.header} #${dailyNumber(r.day)}`, ""];
  for (const s of r.scores) {
    const n = Math.max(1, Math.min(BAR_MAX, Math.ceil(Math.abs(s) / BAR_STEP)));
    lines.push(`${(s > 0 ? "🟩" : "🟥").repeat(n)} ${signedNum(s)}`);
  }
  const place = r.place ? `${MEDALS[r.place - 1]} ${COPY.places[r.place - 1]}  ` : "";
  lines.push("", `${place}💰 ${signedNum(r.total)}`, "", STORE_URL);
  return lines.join("\n");
}
