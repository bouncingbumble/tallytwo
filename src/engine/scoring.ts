/**
 * Losers pay one point per card still in hand, doubled at ten or more cards, tripled at
 * thirteen (they never played at all). The winner collects the pot, so every round's deltas
 * sum to zero.
 */
import { type Card, RANK_TWO, rank } from "./cards";
import type { RuleConfig } from "./rules";

export function cardPenalty(cardsLeft: number): number {
  return cardsLeft * (cardsLeft >= 13 ? 3 : cardsLeft >= 10 ? 2 : 1);
}

/**
 * counts[i] = cards left in seat i's hand; twos[i] = how many of them are 2s that double the
 * penalty (Deuces cost double). Returns the signed delta per seat.
 */
export function roundScore(counts: readonly number[], twos: readonly number[] = []): number[] {
  const pay = counts.map((n, i) => cardPenalty(n) * 2 ** (twos[i] ?? 0));
  const pot = pay.reduce((a, b) => a + b, 0);
  return counts.map((n, i) => (n === 0 ? pot : -pay[i]));
}

/** The round's deltas for the hands left, under the table's rules. */
export function handsScore(hands: readonly (readonly Card[])[], rules: RuleConfig): number[] {
  const twos = hands.map((h) => (rules.deucesDouble ? h.filter((c) => rank(c) === RANK_TWO).length : 0));
  return roundScore(
    hands.map((h) => h.length),
    twos,
  );
}
