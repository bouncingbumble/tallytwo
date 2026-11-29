/**
 * The Full house unlock on this device: hydrated from the StoragePort, then checked against the
 * store at launch (unlock.ts reconcile), bought and restored through the PurchasePort. Scenes read
 * `unlocked`, `price`, `busy` and `message`; nothing else decides what is locked. PURE apart from
 * the two ports.
 */
import type { StoragePort } from "../settings/storage";
import { Observable } from "./observable";
import { type BuyResult, LOCKED, type PurchasePort, UNLOCK_KEY, type Unlock, parseUnlock, reconcile, serializeUnlock } from "./unlock";

/** What the unlock sheet says after a buy or a restore. */
export type UnlockMessage = "thanks" | "restored" | "nothingToRestore" | "pending" | "failed" | "unavailable" | null;

export class UnlockStore extends Observable {
  #unlock: Unlock = LOCKED;
  #price: string | null = null;
  #busy = false;
  #message: UnlockMessage = null;
  readonly #storage: StoragePort;
  readonly #port: PurchasePort;
  readonly #now: () => number;

  constructor(storage: StoragePort, port: PurchasePort, now: () => number = Date.now) {
    super();
    this.#storage = storage;
    this.#port = port;
    this.#now = now;
  }

  get unlocked(): boolean {
    return this.#unlock.unlocked;
  }
  get unlock(): Unlock {
    return this.#unlock;
  }
  /** The localized price once the store has said, else null. */
  get price(): string | null {
    return this.#price;
  }
  /** A purchase or restore is in flight. */
  get busy(): boolean {
    return this.#busy;
  }
  get message(): UnlockMessage {
    return this.#message;
  }
  get store(): PurchasePort["kind"] {
    return this.#port.kind;
  }

  /** Read the device, then ask the store whether the unlock is owned (it wins when it knows). */
  async hydrate(): Promise<void> {
    let stored = LOCKED;
    try {
      stored = parseUnlock(await this.#storage.get(UNLOCK_KEY));
    } catch {
      stored = LOCKED;
    }
    this.#set(stored, false);
    let owned: boolean | null = null;
    try {
      owned = await this.#port.owned();
    } catch {
      owned = null;
    }
    this.#set(reconcile(this.#unlock, owned, this.#now()));
    void this.loadPrice();
  }

  /** Ask the store for the price (again, after a failure). */
  async loadPrice(): Promise<void> {
    try {
      const p = await this.#port.price();
      if (p !== this.#price) {
        this.#price = p;
        this.emit();
      }
    } catch {
      // no price: the sheet says the store is unavailable
    }
  }

  async buy(): Promise<BuyResult> {
    if (this.#busy || this.unlocked) return this.unlocked ? "purchased" : "failed";
    this.#begin();
    let r: { result: BuyResult; owned: boolean };
    try {
      r = await this.#port.buy();
    } catch {
      r = { result: "failed", owned: false };
    }
    if (r.owned) this.#set({ unlocked: true, source: this.#port.kind === "test" ? "test" : "store", at: this.#now() });
    this.#end(r.owned ? "thanks" : r.result === "pending" ? "pending" : r.result === "failed" ? "failed" : r.result === "unavailable" ? "unavailable" : null);
    return r.owned ? "purchased" : r.result;
  }

  async restore(): Promise<boolean> {
    if (this.#busy) return this.unlocked;
    this.#begin();
    let owned = false;
    try {
      owned = await this.#port.restore();
    } catch {
      owned = false;
    }
    if (owned && !this.unlocked) this.#set({ unlocked: true, source: this.#port.kind === "test" ? "test" : "store", at: this.#now() });
    this.#end(owned ? "restored" : this.#port.kind === "none" ? "unavailable" : "nothingToRestore");
    return owned;
  }

  /** Test store only: lock again, to try the free game. */
  resetTest(): void {
    if (this.#port.kind !== "test") return;
    this.#message = null;
    this.#set(LOCKED);
  }

  clearMessage(): void {
    if (this.#message === null) return;
    this.#message = null;
    this.emit();
  }

  #begin(): void {
    this.#busy = true;
    this.#message = null;
    this.emit();
  }

  #end(message: UnlockMessage): void {
    this.#busy = false;
    this.#message = message;
    this.emit();
  }

  #set(u: Unlock, save = true): void {
    const same = u.unlocked === this.#unlock.unlocked && u.source === this.#unlock.source && u.at === this.#unlock.at;
    this.#unlock = u;
    if (same) return;
    if (save) this.#storage.set(UNLOCK_KEY, serializeUnlock(u)).catch(() => {});
    this.emit();
  }
}
