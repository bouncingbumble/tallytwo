/** Drift's own few settings, kept in localStorage apart from the saloon's. WEB bucket. */
import type { Difficulty } from "../ai/choose";
import type { GameSpeed } from "../game/timing";

export interface Prefs {
  music: boolean;
  sounds: boolean;
  haptics: boolean;
  difficulty: Difficulty;
  speed: GameSpeed;
  /** Has seen the gesture hints through a first round. */
  taught: boolean;
}

const KEY = "drift.prefs.v1";
const DEFAULTS: Prefs = { music: true, sounds: true, haptics: true, difficulty: "easy", speed: "slow", taught: false };

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      music: typeof p.music === "boolean" ? p.music : DEFAULTS.music,
      sounds: typeof p.sounds === "boolean" ? p.sounds : DEFAULTS.sounds,
      haptics: typeof p.haptics === "boolean" ? p.haptics : DEFAULTS.haptics,
      difficulty: p.difficulty === "easy" || p.difficulty === "medium" || p.difficulty === "hard" ? p.difficulty : DEFAULTS.difficulty,
      // calm is the "slow" tier (half the pace of the old calm, "normal"); brisk is "fast"
      speed: p.speed === "fast" ? "fast" : "slow",
      taught: p.taught === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // private mode or full: the settings last for this visit
  }
}
