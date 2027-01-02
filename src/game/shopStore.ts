/**
 * The General Store's purse on this device: hydrated once from the StoragePort, saved after every
 * change. main.ts pays winnings in (earn); the store sheet buys and equips. PURE apart from the port.
 */
import type { StoragePort } from "../settings/storage";
import { Observable } from "./observable";
import { EMPTY_PURSE, type Look, type Purse, SHOP_KEY, buy, earn, equip, lookOf, parsePurse, seatsFor, serializePurse } from "./shop";
import type { Seat } from "../engine/reducer";

export class ShopStore extends Observable {
  #purse: Purse = EMPTY_PURSE;
  /** Winnings paid in before the read finished (a very fast first match), kept on top of it. */
  #early = 0;
  #loaded = false;
  readonly #storage: StoragePort;

  constructor(storage: StoragePort) {
    super();
    this.#storage = storage;
  }

  get purse(): Purse {
    return this.#purse;
  }
  get balance(): number {
    return this.#purse.balance;
  }
  get look(): Look {
    return lookOf(this.#purse);
  }
  get deck(): string {
    return this.#purse.equipped.deck;
  }
  /** The chairs for the next regular match. */
  get seats(): Seat[] {
    return seatsFor(this.#purse);
  }

  async hydrate(): Promise<void> {
    let p = EMPTY_PURSE;
    try {
      p = parsePurse(await this.#storage.get(SHOP_KEY));
    } catch {
      p = EMPTY_PURSE;
    }
    this.#loaded = true;
    this.#set(earn(p, this.#early));
  }

  earn(amount: number): void {
    if (!this.#loaded) this.#early += Math.max(0, amount);
    this.#set(earn(this.#purse, amount));
  }

  buy(id: string): void {
    this.#set(buy(this.#purse, id));
  }

  equip(id: string): void {
    this.#set(equip(this.#purse, id));
  }

  #set(p: Purse): void {
    if (p === this.#purse) return;
    this.#purse = p;
    if (this.#loaded) this.#storage.set(SHOP_KEY, serializePurse(p)).catch(() => {});
    this.emit();
  }
}
