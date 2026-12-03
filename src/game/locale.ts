/**
 * The player's language and region: which copy to show (copy.ts) and which table rules a new
 * player starts on (engine/rules.ts TableStyle). PURE, bar device*() reading the browser's globals.
 */
import type { TableStyle } from "../engine/rules";

export type Lang = "en" | "zh-Hant" | "zh-Hans";

/** The first of the player's languages the game has copy for; `?lang=zh-Hant` overrides. */
export function pickLang(languages: readonly string[], search = ""): Lang {
  const forced = /[?&]lang=([^&]*)/.exec(search)?.[1];
  for (const raw of forced ? [decodeURIComponent(forced), ...languages] : languages) {
    const l = raw.toLowerCase();
    if (l.startsWith("en")) return "en";
    // Traditional Chinese: Hong Kong, Taiwan, Macau, or tagged Hant; any other Chinese is Simplified
    if (/^zh-(hant|tw|hk|mo)\b/.test(l)) return "zh-Hant";
    if (/^zh\b/.test(l)) return "zh-Hans";
  }
  return "en";
}

/** The table rules of the player's region: an explicit language region first, then the time zone. */
export function pickTable(languages: readonly string[], timeZone: string): TableStyle {
  for (const raw of languages) {
    const l = raw.toLowerCase();
    if (/-tw\b/.test(l)) return "tw";
    if (/-ph\b/.test(l) || /^(fil|tl)\b/.test(l)) return "ph";
    if (/-(hk|mo)\b/.test(l)) return "hk";
  }
  if (timeZone === "Asia/Taipei") return "tw";
  if (timeZone === "Asia/Manila") return "ph";
  return "hk";
}

type Globals = { document?: unknown; navigator?: { languages?: readonly string[] }; location?: { search?: string } };
const g = globalThis as Globals;
// under node (the tests) there is no document: English and Hong Kong, whatever the machine's locale
const languages = (): readonly string[] => (g.document ? (g.navigator?.languages ?? []) : []);

export const deviceLang = (): Lang => pickLang(languages(), g.document ? (g.location?.search ?? "") : "");

export function deviceTable(): TableStyle {
  let tz = "";
  try {
    tz = g.document ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  } catch {
    tz = "";
  }
  return pickTable(languages(), tz);
}
