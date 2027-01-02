/**
 * The General Store: what can be bought with winnings, the purse, and what is owned and worn.
 * Earned only by playing: $1 for every point a match ends up, and a bonus for winning the daily
 * challenge (practice days earn nothing). Nothing here is paid for with real money. PURE.
 */
import { DEFAULT_SEATS, type Seat } from "../engine/reducer";
import type { PersonalityKey } from "../ai/personalities";

export const SHOP_KEY = "tallytwo.shop";
/** Finishing first in the day's real challenge pays this on top of the points. */
export const DAILY_WIN_BONUS = 25;

export type ShopCategory = "deck" | "foe" | "avatar" | "accessory" | "bling";
export const CATEGORIES: readonly ShopCategory[] = ["deck", "foe", "avatar", "accessory", "bling"];

export interface ShopItem {
  id: string;
  cat: ShopCategory;
  price: number;
}

/** A foe takes one regular's chair (1-3) and plays in that regular's style under its own name. */
export interface FoeItem extends ShopItem {
  cat: "foe";
  seat: 1 | 2 | 3;
  name: string;
  personality: PersonalityKey;
}

export const FOES: readonly FoeItem[] = [
  { id: "foe.kid", cat: "foe", price: 120, seat: 1, name: "Sundown Kid", personality: "outlaw" },
  { id: "foe.doc", cat: "foe", price: 100, seat: 2, name: "Doc Holloway", personality: "marshal" },
  { id: "foe.rose", cat: "foe", price: 80, seat: 3, name: "Calamity Rose", personality: "gambler" },
];

export const ITEMS: readonly ShopItem[] = [
  { id: "deck.classic", cat: "deck", price: 0 },
  { id: "deck.midnight", cat: "deck", price: 40 },
  { id: "deck.cactus", cat: "deck", price: 60 },
  { id: "deck.goldrush", cat: "deck", price: 120 },
  ...FOES,
  { id: "avatar.drifter", cat: "avatar", price: 0 },
  { id: "avatar.prospector", cat: "avatar", price: 50 },
  { id: "avatar.cowgirl", cat: "avatar", price: 50 },
  { id: "avatar.bandit", cat: "avatar", price: 75 },
  { id: "acc.bandana", cat: "accessory", price: 20 },
  { id: "acc.moustache", cat: "accessory", price: 25 },
  { id: "acc.eyepatch", cat: "accessory", price: 30 },
  { id: "bling.star", cat: "bling", price: 60 },
  { id: "bling.spurs", cat: "bling", price: 40 },
  { id: "bling.chain", cat: "bling", price: 80 },
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemById = (id: string): ShopItem | undefined => BY_ID.get(id);
export const itemsIn = (cat: ShopCategory): ShopItem[] => ITEMS.filter((i) => i.cat === cat);
/** The regulars' names by chair, for "takes Dusty Vane's chair". */
export const DEFAULT_NAMES: readonly string[] = DEFAULT_SEATS.map((s) => s.name);
/** The foe sitting under this name, if it is one of the store's. */
export const foeByName = (name: string): FoeItem | undefined => FOES.find((f) => f.name === name);

export interface Equipped {
  deck: string;
  avatar: string;
  /** One accessory at a time, or none. */
  accessory: string | null;
  /** Any number of bling pieces: they sit in different places. */
  bling: string[];
  /** Foes at the table, at most one per chair. */
  foes: string[];
}

export interface Purse {
  balance: number;
  owned: string[];
  equipped: Equipped;
}

const FREE = ITEMS.filter((i) => i.price === 0).map((i) => i.id);
export const EMPTY_PURSE: Purse = { balance: 0, owned: FREE, equipped: { deck: "deck.classic", avatar: "avatar.drifter", accessory: null, bling: [], foes: [] } };

/** What the player's portrait wears, as one value (and one cache key). */
export interface Look {
  avatar: string;
  accessory: string | null;
  bling: readonly string[];
}
export const lookOf = (p: Purse): Look => ({ avatar: p.equipped.avatar, accessory: p.equipped.accessory, bling: p.equipped.bling });
export const lookKey = (l: Look): string => [l.avatar, l.accessory ?? "-", ...[...l.bling].sort()].join("|");

export const owns = (p: Purse, id: string): boolean => p.owned.includes(id);
export const isEquipped = (p: Purse, id: string): boolean => {
  const e = p.equipped;
  return e.deck === id || e.avatar === id || e.accessory === id || e.bling.includes(id) || e.foes.includes(id);
};
export const canAfford = (p: Purse, id: string): boolean => (itemById(id)?.price ?? Infinity) <= p.balance;

/** Add winnings; nothing for a loss. */
export const earn = (p: Purse, amount: number): Purse => (amount > 0 ? { ...p, balance: p.balance + Math.floor(amount) } : p);

/** A match's winnings: $1 a point of the player's final tally, nothing below zero. */
export const matchWinnings = (total: number): number => Math.max(0, Math.floor(total));

/** Buy it if it is not owned and the purse covers it, and put it on. */
export function buy(p: Purse, id: string): Purse {
  const item = itemById(id);
  if (!item || owns(p, id) || p.balance < item.price) return p;
  return equip({ ...p, balance: p.balance - item.price, owned: [...p.owned, id] }, id);
}

/**
 * Wear an owned item. A deck or avatar replaces the one in use; an accessory, bling or a foe
 * already on comes off again (so the same tap toggles it); a foe takes its chair from any other.
 */
export function equip(p: Purse, id: string): Purse {
  const item = itemById(id);
  if (!item || !owns(p, id)) return p;
  const e = p.equipped;
  const toggle = (list: readonly string[]) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  switch (item.cat) {
    case "deck":
      return { ...p, equipped: { ...e, deck: id } };
    case "avatar":
      return { ...p, equipped: { ...e, avatar: id } };
    case "accessory":
      return { ...p, equipped: { ...e, accessory: e.accessory === id ? null : id } };
    case "bling":
      return { ...p, equipped: { ...e, bling: toggle(e.bling) } };
    case "foe": {
      const seat = (item as FoeItem).seat;
      const others = e.foes.filter((f) => f === id || FOES.find((x) => x.id === f)?.seat !== seat);
      return { ...p, equipped: { ...e, foes: toggle(others) } };
    }
  }
}

/** The table a regular match is dealt with: the regulars, with any foes at the table in their chairs. */
export function seatsFor(p: Purse): Seat[] {
  return DEFAULT_SEATS.map((s, i) => {
    const foe = FOES.find((f) => f.seat === i && p.equipped.foes.includes(f.id));
    return foe ? { name: foe.name, kind: "ai", personality: foe.personality } : { ...s };
  });
}

export const serializePurse = (p: Purse): string => JSON.stringify(p);

/** A stored purse, whatever shape it is in: unknown items are dropped, free items always owned. */
export function parsePurse(raw: string | null): Purse {
  if (!raw) return EMPTY_PURSE;
  let o: Partial<Purse>;
  try {
    o = JSON.parse(raw) as Partial<Purse>;
  } catch {
    return EMPTY_PURSE;
  }
  const d = EMPTY_PURSE.equipped;
  const balance = typeof o.balance === "number" && Number.isFinite(o.balance) ? Math.max(0, Math.floor(o.balance)) : 0;
  const owned = [...new Set([...FREE, ...(Array.isArray(o.owned) ? o.owned.filter((id): id is string => typeof id === "string" && BY_ID.has(id)) : [])])];
  const e = (o.equipped ?? {}) as Partial<Equipped>;
  const mine = (id: unknown, cat: ShopCategory): id is string => typeof id === "string" && owned.includes(id) && itemById(id)?.cat === cat;
  const list = (v: unknown, cat: ShopCategory) => (Array.isArray(v) ? [...new Set(v.filter((id) => mine(id, cat)))] : []);
  const foes = list(e.foes, "foe").filter((id, i, all) => all.findIndex((x) => FOES.find((f) => f.id === x)?.seat === FOES.find((f) => f.id === id)?.seat) === i);
  return {
    balance,
    owned,
    equipped: {
      deck: mine(e.deck, "deck") ? e.deck : d.deck,
      avatar: mine(e.avatar, "avatar") ? e.avatar : d.avatar,
      accessory: mine(e.accessory, "accessory") ? e.accessory : null,
      bling: list(e.bling, "bling"),
      foes,
    },
  };
}
