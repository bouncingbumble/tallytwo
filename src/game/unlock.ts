/**
 * Full game: the one-time unlock (an App Store non-consumable, PRODUCT_ID). What it opens, how
 * it is remembered on the device, and the PurchasePort the store is bought through — the iPhone
 * shell's StoreKit over the bridge, a test store in development, or nothing (platform/purchase.ts).
 * PURE.
 *
 * Free: the regular game against Greenhorn and Regular opponents, and today's daily challenge.
 * Unlocked: Card sharp opponents, the daily history beyond the last week, past days'
 * challenges (the archive), the paid house rules, Fast game speed and the other players' cards at
 * the end of a round. The suit order and wrap-around straights are free.
 */
import type { Difficulty } from "../ai/choose";
import { type RuleConfig, withoutHouseRules } from "../engine/rules";
import type { GameSpeed } from "./timing";

export const PRODUCT_ID = "tallytwo.fullgame";
export const UNLOCK_KEY = "tallytwo.unlock";
/** The daily record shows this many days (today included) without the unlock. */
export const FREE_HISTORY_DAYS = 7;

export type Feature = "cardSharp" | "dailyHistory" | "dailyArchive" | "houseRules" | "fastSpeed" | "roundHands";

/** Whether `feature` can be used. Everything is behind the one unlock. */
export const canUse = (unlocked: boolean, _feature: Feature): boolean => unlocked;

/** The opponents actually faced: Card sharp without the unlock plays as Regular (a stored "hard" from before). */
export const allowedDifficulty = (d: Difficulty, unlocked: boolean): Difficulty => (d === "hard" && !canUse(unlocked, "cardSharp") ? "medium" : d);

/** The game speed actually played: Fast without the unlock runs at Normal. */
export const allowedSpeed = (s: GameSpeed, unlocked: boolean): GameSpeed => (s === "fast" && !canUse(unlocked, "fastSpeed") ? "normal" : s);

/** The rules actually played: stored house rules wait, switched off, until the unlock is bought. */
export const allowedRules = (r: RuleConfig, unlocked: boolean): RuleConfig => (canUse(unlocked, "houseRules") ? r : withoutHouseRules(r));

/** How the unlock was obtained: the store (verified by the shell at launch), or the test store. */
export type UnlockSource = "store" | "test";

export interface Unlock {
  unlocked: boolean;
  source: UnlockSource | null;
  /** When it was unlocked (ms), or null. */
  at: number | null;
}

export const LOCKED: Unlock = { unlocked: false, source: null, at: null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A stored blob; anything malformed is locked. Never throws. */
export function parseUnlock(raw: string | null | undefined): Unlock {
  let d: unknown = null;
  try {
    d = raw ? JSON.parse(raw) : null;
  } catch {
    d = null;
  }
  if (!isObj(d) || d.unlocked !== true) return LOCKED;
  const source = d.source === "store" || d.source === "test" ? d.source : null;
  return { unlocked: true, source, at: typeof d.at === "number" && Number.isFinite(d.at) ? d.at : null };
}

export const serializeUnlock = (u: Unlock): string => JSON.stringify(u);

/**
 * What the device believes after the store answers at launch: owned unlocks; not owned locks an
 * unlock that came from the store (a refund, or another Apple ID) but leaves a test unlock alone;
 * no answer (no store, offline) keeps what was stored.
 */
export function reconcile(stored: Unlock, owned: boolean | null, now: number): Unlock {
  if (owned === true) return stored.unlocked && stored.source === "store" ? stored : { unlocked: true, source: "store", at: stored.at ?? now };
  if (owned === false && stored.unlocked && stored.source === "store") return LOCKED;
  return stored;
}

export type BuyResult = "purchased" | "cancelled" | "pending" | "failed" | "unavailable";

/** Where the unlock is bought. */
export interface PurchasePort {
  /** Which store this is: the iPhone app's App Store, the test store, or none (a plain browser). */
  readonly kind: "appstore" | "test" | "none";
  /** The localized price ("$1.99"), or null when it cannot be had. */
  price(): Promise<string | null>;
  /** Show the purchase sheet; resolves when it closes. */
  buy(): Promise<{ result: BuyResult; owned: boolean }>;
  /** Restore purchases: whether the unlock is owned. */
  restore(): Promise<boolean>;
  /** At launch: whether the unlock is owned, or null when the store cannot say. */
  owned(): Promise<boolean | null>;
}
