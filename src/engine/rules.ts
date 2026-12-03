/**
 * Every disputed table rule is a flag. The defaults are the Hong Kong game.
 *
 * `table` picks a region's suit order. Suits are stored by strength (cards.ts), so the order only
 * changes which suit each strength wears: the engine and the AI play the same game at every table,
 * and the lowest three (3♦ in Hong Kong, 3♣ in Taiwan and the Philippines) always leads.
 *
 * The house rules (bombs to rounds) are part of the full game (game/unlock.ts allowedRules).
 *
 * Fixed, not flags: a seat that passes may play again if the trick comes back round (unless
 * strictPass), and flushes compare by suit first, then highest card.
 */
import { MATCH_ROUNDS } from "./state";

/** Hong Kong, Taiwan (大老二) or the Philippines (Pusoy Dos). */
export type TableStyle = "hk" | "tw" | "ph";
export const TABLE_STYLES: readonly TableStyle[] = ["hk", "tw", "ph"];

/** The match lengths a player can pick (the full game's house rule). */
export const MATCH_LENGTHS: readonly number[] = [4, 8, 16];

export interface RuleConfig {
  /** Allow A-2-3-4-5 and 2-3-4-5-6 as straights, ranked below every other straight. */
  straightWrap: boolean;
  /** Whose suit order the cards wear. Fixed for a match once dealt. */
  table: TableStyle;
  /** A four of a kind or a straight flush beats any single or pair. */
  bombs: boolean;
  /** The last round's winner leads the next round with anything, instead of the lowest three. */
  winnerLeads: boolean;
  /** A seat that passes sits out until the table clears. */
  strictPass: boolean;
  /** Each 2 left in a loser's hand doubles what they pay. */
  deucesDouble: boolean;
  /** Rounds in a match. Fixed for a match once dealt. */
  rounds: number;
}

export const DEFAULT_RULES: RuleConfig = {
  straightWrap: false,
  table: "hk",
  bombs: false,
  winnerLeads: false,
  strictPass: false,
  deucesDouble: false,
  rounds: MATCH_ROUNDS,
};

export const withRules = (patch: Partial<RuleConfig>): RuleConfig => ({ ...DEFAULT_RULES, ...patch });

/** The same rules with every house rule at its default: what a table without the full game plays. */
export const withoutHouseRules = (r: RuleConfig): RuleConfig => ({
  ...r,
  bombs: false,
  winnerLeads: false,
  strictPass: false,
  deucesDouble: false,
  rounds: MATCH_ROUNDS,
});
