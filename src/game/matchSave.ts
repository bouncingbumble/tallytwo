/**
 * The match in progress, saved on every change so closing the app mid-game resumes it at the
 * next launch. Written through the same StoragePort as the settings; cleared (an empty string)
 * when the match is quit. PURE apart from the port.
 */
import { DEFAULT_RULES } from "../engine/rules";
import type { StoragePort } from "../settings/storage";
import type { AppState } from "./appReducer";
import type { GameStore } from "./store";

export const MATCH_KEY = "tallytwo.match";

export interface SavedMatch {
  state: AppState;
  /** The AI's random stream, so the rest of the round plays as it would have. */
  aiRngState: number;
}

export function serializeMatch(state: AppState, aiRngState: number): string {
  if (!state.game) return "";
  return JSON.stringify({ v: 1, game: state.game, daily: state.daily, practice: state.practice, aiRngState });
}

const PHASES = new Set(["playing", "roundover", "scored"]);

/** A save from this version of the game, or null for nothing, garbage or an older shape. */
export function parseMatch(raw: string | null): SavedMatch | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const g = o.game as Record<string, unknown> | null;
    const ok =
      o.v === 1 &&
      typeof o.aiRngState === "number" &&
      (o.daily === null || typeof o.daily === "string") &&
      typeof o.practice === "boolean" &&
      typeof g === "object" &&
      g !== null &&
      PHASES.has(g.phase as string) &&
      Array.isArray(g.players) &&
      Array.isArray(g.totals) &&
      Array.isArray(g.history);
    if (!ok) return null;
    // a save from before a rule existed plays it at its default
    const game = { ...(o.game as NonNullable<AppState["game"]>), rules: { ...DEFAULT_RULES, ...(g.rules as object) } };
    return { state: { game, dealId: 0, daily: o.daily as string | null, practice: o.practice as boolean }, aiRngState: o.aiRngState as number };
  } catch {
    return null;
  }
}

/** Save the match on every change from now on, and put back the one saved last time. */
export async function keepMatch(game: GameStore, storage: StoragePort): Promise<void> {
  let last = game.state.game;
  game.subscribe(() => {
    const g = game.state.game;
    if (g === last) return;
    last = g;
    storage.set(MATCH_KEY, serializeMatch(game.state, game.aiRngState)).catch(() => {});
  });
  let saved: SavedMatch | null = null;
  try {
    saved = parseMatch(await storage.get(MATCH_KEY));
  } catch {
    saved = null;
  }
  if (saved) game.restore(saved);
}
