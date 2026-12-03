import type { Combo, FiveCardType } from "./combos";
import type { RuleConfig } from "./rules";

/**
 * Five-card hands rank by category first: any flush beats any straight, and so on up.
 * Within a category the combo key decides.
 */
export const FIVE_CARD_ORDER: Record<FiveCardType, number> = {
  straight: 0,
  flush: 1,
  fullhouse: 2,
  four: 3,
  straightflush: 4,
};

const isFive = (c: Combo): c is Combo & { type: FiveCardType } => c.cards.length === 5;

/** A four of a kind or a straight flush: with the bombs house rule, it beats any single or pair. */
const isBomb = (c: Combo): boolean => c.type === "four" || c.type === "straightflush";

/** Does `a` beat `b`? Anything beats an empty table. Card counts must match, bar a bomb. */
export function beats(a: Combo, b: Combo | null, rules?: RuleConfig): boolean {
  if (!b) return true;
  if (rules?.bombs && isBomb(a) && b.cards.length < 5) return true;
  if (a.cards.length !== b.cards.length) return false;
  if (isFive(a) && isFive(b)) {
    const ca = FIVE_CARD_ORDER[a.type];
    const cb = FIVE_CARD_ORDER[b.type];
    return ca !== cb ? ca > cb : a.key > b.key;
  }
  return a.type === b.type && a.key > b.key;
}
