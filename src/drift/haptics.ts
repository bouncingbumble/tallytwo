/**
 * Haptics on the web. WEB bucket.
 *
 * - iPhone Safari (iOS 18+): there is no Vibration API, but toggling an `<input type="checkbox" switch>`
 *   plays the system's selection tick. Clicking its label from inside a touch handler does that
 *   without showing anything, so every tick here must come from a user gesture (the gesture code calls
 *   these directly in its pointer handlers).
 * - Android Chrome: navigator.vibrate with short patterns.
 * - A native shell (docs/SHELL.md): the bridge's `haptic` message, which the shell plays as a real
 *   UIImpactFeedbackGenerator; that path also works outside a gesture (an opponent's play).
 */
import { bridge } from "../platform/bridge";

export type Haptic = "tick" | "select" | "play" | "pass" | "deny" | "win";

const PATTERNS: Record<Haptic, number | number[]> = {
  tick: 6,
  select: 10,
  play: [16, 40, 10],
  pass: [8, 30, 8],
  deny: [12, 50, 12, 50, 12],
  win: [20, 60, 20, 60, 40],
};

/** How many switch taps each kind is on iOS (taps closer than ~35 ms merge into one). */
const IOS_TAPS: Record<Haptic, number> = { tick: 1, select: 1, play: 2, pass: 1, deny: 3, win: 3 };
const IOS_GAP_MS = 55;

let label: HTMLLabelElement | null = null;
let enabled = true;

function iosSwitch(): HTMLLabelElement {
  if (label) return label;
  label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText = "position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  return label;
}

const canVibrate = (): boolean => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function setHaptics(on: boolean): void {
  enabled = on;
}

/** Play a haptic. Call from a pointer handler for it to reach an iPhone in Safari. */
export function haptic(kind: Haptic): void {
  if (!enabled) return;
  if (bridge.host === "ios" || bridge.host === "android") {
    bridge.send("haptic", { kind: kind === "win" ? "win" : kind === "play" ? "slap" : "deal" });
    return;
  }
  if (canVibrate()) {
    navigator.vibrate(PATTERNS[kind]);
    return;
  }
  const l = iosSwitch();
  const taps = IOS_TAPS[kind];
  l.click();
  for (let i = 1; i < taps; i++) setTimeout(() => l.click(), i * IOS_GAP_MS);
}
