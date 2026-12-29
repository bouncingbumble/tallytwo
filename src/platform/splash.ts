/**
 * The splash's script half (index.html #splash, styles/splash.css): its cards are dealt as the
 * assets load; then the doors swing and the screen goes in through them. WEB bucket.
 */

/** The splash stays up at least this long after the page opened, so a cached launch does not flash it. */
const MIN_MS = 1300;
const AJAR_MS = 130;
const OPEN_MS = 300;
const GONE_MS = 760;

const el = (): HTMLElement | null => document.getElementById("splash");

/** The Rye font is in: the name can show. */
export const splashLetters = (): void => el()?.classList.add("lettered");

/** `p` (0-1) of the assets are in: that share of the thirteen cards is down. */
export function splashProgress(p: number): void {
  const cards = el()?.querySelectorAll(".deal i") ?? [];
  cards.forEach((c, i) => c.classList.toggle("down", (i + 1) / cards.length <= p + 1e-6));
}

export const removeSplash = (): void => el()?.remove();

/** Everything is loaded: `start` the game behind the splash, then open the doors onto it. */
export function hideSplash(reduced: boolean, start: () => void): void {
  splashProgress(1);
  setTimeout(() => {
    start();
    const s = el();
    if (!s) return;
    if (reduced) return s.remove();
    const step = (ms: number, fn: () => void) => setTimeout(fn, ms);
    step(AJAR_MS, () => s.classList.add("ajar"));
    step(OPEN_MS, () => s.classList.add("swung", "leaving"));
    step(GONE_MS, () => s.remove());
  }, Math.max(0, MIN_MS - performance.now()));
}
