/**
 * What the scenes reach: the stores, the open sheet, the ?seed= and the clipboard. Set once by
 * main.ts before the Phaser game boots; scenes read it, never construct it.
 */
import type { Value } from "../game/observable";
import type { Sheet } from "../game/selectors";
import type { DailyStore } from "../game/dailyStore";
import type { GameStore } from "../game/store";
import type { ShopStore } from "../game/shopStore";
import type { UnlockStore } from "../game/unlockStore";
import type { SettingsStore } from "../settings/store";

export interface Services {
  game: GameStore;
  settings: SettingsStore;
  /** The daily challenge's results on this device. */
  daily: DailyStore;
  /** The full game unlock: what is open, the price, buying and restoring. */
  unlock: UnlockStore;
  /** The General Store: the purse, what is owned and what is worn. */
  shop: ShopStore;
  sheet: Value<Sheet>;
  /** Set by the daily and archive sheets' Play: the title deals that day through its doors (practice for a past day) and clears it. */
  dailyRequest: Value<{ day: string; practice: boolean } | null>;
  /** A fixed ?seed= replays the same deal every time; without one, each deal draws a fresh seed. */
  seed: number | undefined;
  /** Lunar New Year (game/season.ts) on the day the app opened, or ?season=lny. */
  festive: boolean;
  /** A render-time error (not an engine throw: those are the store's crash report). */
  fault: Value<Error | null>;
  /** A newer build is installed and waiting (platform/offline.ts); apply() hands over and reloads. */
  update: { readonly ready: Value<boolean>; apply(): void };
  /** Add to Home Screen (platform/install.ts): "prompt" opens the browser's dialog, "ios" needs the steps shown. */
  install: { readonly mode: Value<"none" | "prompt" | "ios">; run(): void };
}

let current: Services | null = null;

export function provide(s: Services): void {
  current = s;
}

export function services(): Services {
  if (!current) throw new Error("services() before provide()");
  return current;
}

/** Resolves false instead of throwing when the clipboard is missing or refuses (no permission, plain http on a LAN phone). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
