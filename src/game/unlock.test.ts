/** The full game unlock: what it gates, how it is remembered, and the store that sells it. */
import { expect, test } from "vitest";
import { memoryStorage } from "../settings/storage";
import { DEFAULT_RULES, withRules } from "../engine/rules";
import { LOCKED, type PurchasePort, UNLOCK_KEY, allowedDifficulty, allowedRules, allowedSpeed, canUse, parseUnlock, reconcile, serializeUnlock } from "./unlock";
import { UnlockStore } from "./unlockStore";

test("everything is behind the one unlock; a stored Card sharp plays as Regular until it is bought", () => {
  for (const f of ["cardSharp", "dailyHistory", "dailyArchive", "houseRules"] as const) {
    expect(canUse(false, f)).toBe(false);
    expect(canUse(true, f)).toBe(true);
  }
  expect(allowedDifficulty("hard", false)).toBe("medium");
  expect(allowedDifficulty("hard", true)).toBe("hard");
  expect(allowedDifficulty("easy", false)).toBe("easy");
});

test("house rules play only with the unlock; the table's suit order and wrap are free", () => {
  const house = withRules({ bombs: true, rounds: 4, table: "tw", straightWrap: true });
  expect(allowedRules(house, true)).toBe(house);
  expect(allowedRules(house, false)).toEqual({ ...DEFAULT_RULES, table: "tw", straightWrap: true });
});

test("Fast plays as Normal until the unlock; Slow and Normal are free", () => {
  expect(allowedSpeed("fast", false)).toBe("normal");
  expect(allowedSpeed("fast", true)).toBe("fast");
  expect(allowedSpeed("slow", false)).toBe("slow");
});

test("parseUnlock: round-trips, and anything malformed is locked", () => {
  const u = { unlocked: true, source: "store" as const, at: 5 };
  expect(parseUnlock(serializeUnlock(u))).toEqual(u);
  expect(parseUnlock(null)).toEqual(LOCKED);
  expect(parseUnlock("nope")).toEqual(LOCKED);
  expect(parseUnlock(JSON.stringify({ unlocked: "yes" }))).toEqual(LOCKED);
  expect(parseUnlock(JSON.stringify({ unlocked: true, source: "hack", at: "x" }))).toEqual({ unlocked: true, source: null, at: null });
});

test("reconcile: the store's answer at launch wins when it has one", () => {
  const store = { unlocked: true, source: "store" as const, at: 1 };
  const testU = { unlocked: true, source: "test" as const, at: 1 };
  expect(reconcile(LOCKED, true, 9)).toEqual({ unlocked: true, source: "store", at: 9 });
  expect(reconcile(store, true, 9)).toBe(store);
  expect(reconcile(store, false, 9)).toEqual(LOCKED); // refunded, or another Apple ID
  expect(reconcile(testU, false, 9)).toBe(testU);
  expect(reconcile(store, null, 9)).toBe(store); // offline: keep what the device remembers
  expect(reconcile(LOCKED, null, 9)).toBe(LOCKED);
});

/** A store that answers as told and records what it was asked. */
function fakePort(o: Partial<{ owned: boolean | null; buy: { result: "purchased" | "cancelled" | "pending" | "failed"; owned: boolean }; restore: boolean; price: string | null }> = {}): PurchasePort & { calls: string[] } {
  const calls: string[] = [];
  return {
    kind: "appstore",
    calls,
    price: () => (calls.push("price"), Promise.resolve(o.price === undefined ? "$1.99" : o.price)),
    buy: () => (calls.push("buy"), Promise.resolve(o.buy ?? { result: "purchased", owned: true })),
    restore: () => (calls.push("restore"), Promise.resolve(o.restore ?? false)),
    owned: () => (calls.push("owned"), Promise.resolve(o.owned ?? null)),
  };
}

test("UnlockStore: hydrates locked, buys, remembers, and is relocked by a refund at the next launch", async () => {
  const storage = memoryStorage();
  const s = new UnlockStore(storage, fakePort(), () => 7);
  await s.hydrate();
  expect(s.unlocked).toBe(false);
  await Promise.resolve();
  expect(s.price).toBe("$1.99");
  expect(await s.buy()).toBe("purchased");
  expect(s.unlocked).toBe(true);
  expect(s.message).toBe("thanks");
  expect(parseUnlock(storage.data.get(UNLOCK_KEY))).toEqual({ unlocked: true, source: "store", at: 7 });
  // the next launch: still owned
  const again = new UnlockStore(storage, fakePort({ owned: true }));
  await again.hydrate();
  expect(again.unlocked).toBe(true);
  // a later launch after a refund
  const refunded = new UnlockStore(storage, fakePort({ owned: false }));
  await refunded.hydrate();
  expect(refunded.unlocked).toBe(false);
});

test("UnlockStore: a cancelled or pending purchase leaves it locked and says why; restore finds it or says nothing to restore", async () => {
  const cancelled = new UnlockStore(memoryStorage(), fakePort({ buy: { result: "cancelled", owned: false } }));
  await cancelled.hydrate();
  expect(await cancelled.buy()).toBe("cancelled");
  expect(cancelled.unlocked).toBe(false);
  expect(cancelled.message).toBeNull();
  const pending = new UnlockStore(memoryStorage(), fakePort({ buy: { result: "pending", owned: false } }));
  await pending.hydrate();
  await pending.buy();
  expect(pending.message).toBe("pending");
  const nothing = new UnlockStore(memoryStorage(), fakePort());
  await nothing.hydrate();
  expect(await nothing.restore()).toBe(false);
  expect(nothing.message).toBe("nothingToRestore");
  const found = new UnlockStore(memoryStorage(), fakePort({ restore: true }));
  await found.hydrate();
  expect(await found.restore()).toBe(true);
  expect(found.unlocked).toBe(true);
  expect(found.message).toBe("restored");
});

test("UnlockStore: an unreadable device and a silent store start locked", async () => {
  const s = new UnlockStore({ get: () => Promise.reject(new Error("x")), set: () => Promise.resolve() }, { ...fakePort(), owned: () => Promise.reject(new Error("offline")) });
  await s.hydrate();
  expect(s.unlocked).toBe(false);
});
