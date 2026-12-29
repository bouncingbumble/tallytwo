/**
 * The score pad for a match played with real cards: who is at the table, what each round left in
 * their hands, and the tallies. The points come from engine/scoring.ts, so a kitchen-table match
 * scores exactly as the game does. PURE.
 */
import { roundScore } from "../engine/scoring";

export const ROUNDS = 8;
export const HAND = 13;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
/** One deck deals four hands; a bigger table shuffles in part of a second (6 players: 52 + 26 cards). */
export const DECK = 52;
export const extraCards = (seats: number): number => Math.max(0, seats * HAND - DECK);
/** The most 2s that can be about: which cards of the second deck went in is the table's business. */
const deuces = (seats: number): number => (extraCards(seats) > 0 ? 8 : 4);

/** One round as it is keyed in: cards[i] = cards left in seat i's hand, null = not keyed yet, 0 = went out. */
export interface Entry {
  cards: (number | null)[];
  /** How many of them are 2s (only asked for when deuces cost double). */
  twos: number[];
}

export interface Match {
  /** Still taking names: the cards are not dealt. */
  setup: boolean;
  names: string[];
  deucesDouble: boolean;
  /** The rounds written down, oldest first. */
  rounds: Entry[];
  /** The round being keyed in. */
  draft: Entry;
  /** The seat the number pad fills next; null when every hand is in. */
  active: number | null;
  /** The written round being corrected, or null for the next one. */
  editing: number | null;
}

export const blankEntry = (seats: number): Entry => ({ cards: Array(seats).fill(null), twos: Array(seats).fill(0) });

export const newMatch = (names: readonly string[] = ["", "", "", ""], deucesDouble = false): Match => ({
  setup: true,
  names: [...names],
  deucesDouble,
  rounds: [],
  draft: blankEntry(names.length),
  active: 0,
  editing: null,
});

/** Change how many sit down. Only before the first round is written. */
export function setSeats(m: Match, seats: number): Match {
  if (m.rounds.length > 0 || seats < MIN_PLAYERS || seats > MAX_PLAYERS) return m;
  const names = Array.from({ length: seats }, (_, i) => m.names[i] ?? "");
  return { ...m, names, draft: blankEntry(seats), active: 0 };
}

export const nameOf = (m: Match, seat: number): string => m.names[seat].trim() || `Player ${seat + 1}`;

export const isOver = (m: Match): boolean => m.rounds.length >= ROUNDS;

/** Every hand is in and exactly one of them is empty. */
export const isComplete = (e: Entry): boolean => e.cards.every((c) => c !== null) && e.cards.filter((c) => c === 0).length === 1;

/** The most 2s seat i can be holding: no more than its cards, nor than the others leave in play. */
function maxTwos(e: Entry, seat: number): number {
  const others = e.twos.reduce((a, n, i) => (i === seat ? a : a + n), 0);
  return Math.min(e.cards[seat] ?? 0, deuces(e.cards.length) - others);
}

/**
 * Key `cards` in for the active seat and move the pad to the next empty one. Only one player can
 * go out: a second 0 takes it from the first. Once everyone else holds cards, the last seat must
 * be the one that went out, so it is filled in.
 */
export function keyCards(m: Match, cards: number): Match {
  const seat = m.active;
  if (seat === null || !Number.isInteger(cards) || cards < 0 || cards > HAND) return m;
  const next = m.draft.cards.map((c, i) => (i === seat ? cards : cards === 0 && c === 0 ? null : c));
  const empty = next.flatMap((c, i) => (c === null ? [i] : []));
  if (empty.length === 1 && !next.includes(0)) next[empty.pop()!] = 0;
  const draft: Entry = { cards: next, twos: m.draft.twos.map((n, i) => Math.min(n, next[i] ?? 0)) };
  const n = next.length;
  const active = empty.length === 0 ? null : empty.reduce((a, b) => ((b - seat + n) % n < (a - seat + n) % n ? b : a));
  return { ...m, draft, active };
}

/** One more 2 in seat i's hand, back to none past the most it can hold. */
export function cycleTwos(m: Match, seat: number): Match {
  const twos = m.draft.twos.map((n, i) => (i === seat ? (n >= maxTwos(m.draft, seat) ? 0 : n + 1) : n));
  return { ...m, draft: { ...m.draft, twos } };
}

/** What a finished round is worth to each seat; null while it is still being keyed in. */
export function entryScore(m: Match, e: Entry): number[] | null {
  if (!isComplete(e)) return null;
  return roundScore(e.cards as number[], m.deucesDouble ? e.twos : []);
}

/** Write the draft down: as the next round, or over the one being corrected. */
export function writeRound(m: Match): Match {
  if (!isComplete(m.draft) || (m.editing === null && isOver(m))) return m;
  const rounds = m.editing === null ? [...m.rounds, m.draft] : m.rounds.map((r, i) => (i === m.editing ? m.draft : r));
  return { ...m, rounds, draft: blankEntry(m.names.length), active: 0, editing: null };
}

/** Put a written round back on the pad. */
export function editRound(m: Match, round: number): Match {
  const r = m.rounds[round];
  return r ? { ...m, draft: { cards: [...r.cards], twos: [...r.twos] }, active: null, editing: round } : m;
}

export const cancelEdit = (m: Match): Match => ({ ...m, draft: blankEntry(m.names.length), active: 0, editing: null });

export function totals(m: Match): number[] {
  const sum = m.names.map(() => 0);
  for (const r of m.rounds) entryScore(m, r)?.forEach((d, i) => (sum[i] += d));
  return sum;
}

/** Seats by tally, highest first; equal tallies share a place. */
export function standings(m: Match): { seat: number; total: number; place: number }[] {
  const t = totals(m);
  return t
    .map((total, seat) => ({ seat, total, place: 1 + t.filter((x) => x > total).length }))
    .sort((a, b) => b.total - a.total || a.seat - b.seat);
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

export function shareText(m: Match): string {
  return [`Tally Two · final tally over ${ROUNDS} rounds`, ...standings(m).map((s) => `${s.place}. ${nameOf(m, s.seat)} ${signed(s.total)}`)].join("\n");
}

const isInt = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

function isEntry(v: unknown, seats: number): v is Entry {
  const e = v as Entry | null;
  return (
    typeof e === "object" &&
    e !== null &&
    Array.isArray(e.cards) &&
    e.cards.length === seats &&
    e.cards.every((c) => c === null || isInt(c, 0, HAND)) &&
    Array.isArray(e.twos) &&
    e.twos.length === seats &&
    e.twos.every((n) => isInt(n, 0, deuces(seats)))
  );
}

export const serialize = (m: Match): string => JSON.stringify({ v: 1, ...m });

/** A saved match, or null for nothing, garbage or a shape this version does not know. */
export function parse(raw: string | null): Match | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Match & { v: number };
    const seats = Array.isArray(o.names) ? o.names.length : 0;
    const ok =
      o.v === 1 &&
      isInt(seats, MIN_PLAYERS, MAX_PLAYERS) &&
      o.names.every((n) => typeof n === "string") &&
      typeof o.setup === "boolean" &&
      typeof o.deucesDouble === "boolean" &&
      Array.isArray(o.rounds) &&
      o.rounds.length <= ROUNDS &&
      o.rounds.every((r) => isEntry(r, seats) && isComplete(r)) &&
      isEntry(o.draft, seats) &&
      (o.active === null || isInt(o.active, 0, seats - 1)) &&
      (o.editing === null || isInt(o.editing, 0, o.rounds.length - 1));
    if (!ok) return null;
    const { setup, names, deucesDouble, rounds, draft, active, editing } = o;
    return { setup, names, deucesDouble, rounds, draft, active, editing };
  } catch {
    return null;
  }
}
