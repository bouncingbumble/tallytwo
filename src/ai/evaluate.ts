/**
 * Heuristic knobs and the small evaluation helpers chooseMove() combines. The weights were
 * tuned against the simulation harness; change one and re-run `npm run sim`.
 */
import { type Card, rank } from "../engine/cards";
import type { Combo } from "../engine/combos";
import type { PublicView } from "../engine/state";

export const WEIGHTS = {
  /** An opponent at this many cards or fewer puts the table in the endgame. */
  endgameAt: 2,
  /** How dearly Hard values control cards (2s and aces) outside the endgame. */
  hardControl: 4,
  /** How many of the cheapest moves of each shape are evaluated. */
  perType: 3,
  /** Mild preference for playing low: cost per unit of combo key. */
  keyW: 0.1,
  /** Five-card hands unload fastest and are hardest to beat. */
  fiveBonus: 2.5,
  /** In the endgame, stop feeding cheap singles to a seat about to go out. */
  endgameSingle: 4,
  /** What it costs to let a seat go out, times the chance this move lets it (goOutRisk). */
  goOut: 80,
  /** Hard only: with a seat on its last card, plays this close to the safest one's risk still count as a block. */
  blockSlack: 0.05,
  /** Hard only: a move nothing unseen can beat is worth this much. */
  safeBonus: 2,
  /** Hard's chance of letting a trick go when taking it would not shorten the hand. */
  hardPass: 0.55,
} as const;

/** 2s and aces are the cards worth keeping: how many of them a move spends. */
export function controlSpend(move: Combo): number {
  let s = 0;
  for (const c of move.cards) {
    if (rank(c) === 12) s += 3;
    else if (rank(c) === 11) s += 1;
  }
  return s;
}

/** Every card not yet played and not in my hand: what the opponents hold between them. */
export function unseenList(pub: PublicView, hand: readonly Card[]): Card[] {
  const u: Card[] = [];
  for (let v = 0; v < 52; v++) if (!pub.played.has(v) && !hand.includes(v)) u.push(v);
  return u;
}

/**
 * The chance that a seat down to one or two cards can go out on top of `move`, summed over those
 * seats: one card beats a single if it is higher; two cards beat a pair if they are a higher pair.
 * Any other shape cannot be finished on. `unseen` is what the opponents hold between them.
 */
export function goOutRisk(move: Combo, pub: PublicView, unseen: readonly Card[]): number {
  const n = move.cards.length;
  if (n > 2 || unseen.length < n) return 0;
  const seats = pub.counts.filter((c, i) => i !== pub.me && c === n).length;
  if (!seats) return 0;
  if (n === 1) return (seats * unseen.filter((v) => v > move.key).length) / unseen.length;
  let pairs = 0;
  for (let i = 0; i < unseen.length; i++) for (let j = i + 1; j < unseen.length; j++) if (rank(unseen[i]) === rank(unseen[j]) && Math.max(unseen[i], unseen[j]) > move.key) pairs++;
  return (seats * pairs) / ((unseen.length * (unseen.length - 1)) / 2);
}

/** Can anything still out there beat this move? Singles and pairs only. */
export function unbeatable(move: Combo, unseen: readonly Card[]): boolean {
  const n = move.cards.length;
  if (n === 1) return !unseen.some((v) => v > move.key);
  if (n === 2) {
    const byRank: Record<number, Card[]> = {};
    for (const v of unseen) (byRank[rank(v)] ??= []).push(v);
    for (const r in byRank) if (byRank[r].length >= n && Number(r) * 4 + 3 > move.key) return false;
    return true;
  }
  return false;
}
