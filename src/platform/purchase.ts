/**
 * The PurchasePort (game/unlock.ts) on this platform. WEB bucket.
 *
 * - **appstore**: inside the iPhone or Android app the shell owns StoreKit or Play Billing; every call is a purchase:*
 *   request over the bridge (docs/SHELL.md §5b). The purchase sheet can stay up as long as the
 *   player likes, so buy and restore wait minutes, not the 1.5 s a settings read gets.
 * - **test**: a pretend store for development and for trying the locks (`?purchases=test`, and
 *   every dev build): $1.99, a short "purchase" that always succeeds, restore that finds nothing.
 * - **none**: a plain browser with no store: the price is unavailable and buying says so.
 */
import { type BuyResult, PRODUCT_ID, type PurchasePort } from "../game/unlock";
import type { Bridge } from "./bridge";

const QUICK_MS = 5000;
const SHEET_MS = 10 * 60 * 1000;

export function shellPurchase(b: Pick<Bridge, "request">): PurchasePort {
  const productId = PRODUCT_ID;
  return {
    kind: "appstore",
    async price() {
      return (await b.request("purchase:product", { productId }, QUICK_MS)).price ?? null;
    },
    async buy() {
      const r = await b.request("purchase:buy", { productId }, SHEET_MS);
      return { result: (r.result ?? (r.owned ? "purchased" : "failed")) as BuyResult, owned: r.owned };
    },
    async restore() {
      return (await b.request("purchase:restore", { productId }, SHEET_MS)).owned;
    },
    async owned() {
      try {
        return (await b.request("purchase:status", { productId }, QUICK_MS)).owned;
      } catch {
        return null; // no answer (offline, a slow launch): keep what the device remembers
      }
    },
  };
}

/** A pretend store: a short wait, then success. */
export function testPurchase(delayMs = 700): PurchasePort {
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  return {
    kind: "test",
    price: () => Promise.resolve("$1.99"),
    async buy() {
      await wait();
      return { result: "purchased", owned: true };
    },
    async restore() {
      await wait();
      return false;
    },
    owned: () => Promise.resolve(null),
  };
}

export const noPurchase: PurchasePort = {
  kind: "none",
  price: () => Promise.resolve(null),
  buy: () => Promise.resolve({ result: "unavailable", owned: false }),
  restore: () => Promise.resolve(false),
  owned: () => Promise.resolve(null),
};

/** The app's store (App Store or Google Play) when there is a native shell; the test store in development or with ?purchases=test; else none. */
export function purchasePortFor(b: Pick<Bridge, "host" | "request">, dev: boolean, search: string): PurchasePort {
  if (b.host === "ios" || b.host === "android") return shellPurchase(b);
  if (dev || new URLSearchParams(search).get("purchases") === "test") return testPurchase();
  return noPurchase;
}
