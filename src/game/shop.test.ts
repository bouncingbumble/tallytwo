/** shop.ts: winnings, buying, wearing, the foes' chairs, and reading back a stored purse. */
import { expect, test } from "vitest";
import { EMPTY_PURSE, buy, earn, equip, matchWinnings, parsePurse, seatsFor, serializePurse } from "./shop";

const rich = earn(EMPTY_PURSE, 500);

test("a match pays $1 a point, nothing for a loss", () => {
  expect(matchWinnings(37)).toBe(37);
  expect(matchWinnings(-12)).toBe(0);
  expect(earn(EMPTY_PURSE, 0)).toBe(EMPTY_PURSE);
});

test("buying needs the money, is once only, and puts the item on", () => {
  expect(buy(EMPTY_PURSE, "deck.midnight")).toBe(EMPTY_PURSE);
  const p = buy(rich, "deck.midnight");
  expect(p.balance).toBe(460);
  expect(p.equipped.deck).toBe("deck.midnight");
  expect(buy(p, "deck.midnight")).toBe(p);
});

test("accessories and bling come off on a second tap; decks and avatars just switch", () => {
  let p = buy(rich, "acc.bandana");
  expect(p.equipped.accessory).toBe("acc.bandana");
  expect(equip(p, "acc.bandana").equipped.accessory).toBeNull();
  p = buy(buy(p, "bling.star"), "bling.spurs");
  expect(p.equipped.bling).toEqual(["bling.star", "bling.spurs"]);
  expect(equip(p, "bling.star").equipped.bling).toEqual(["bling.spurs"]);
  expect(equip(p, "deck.classic").equipped.deck).toBe("deck.classic");
  expect(equip(p, "avatar.bandit")).toBe(p); // not owned
});

test("a foe takes its regular's chair at the table", () => {
  const p = buy(rich, "foe.rose");
  const seats = seatsFor(p);
  expect(seats[3]).toEqual({ name: "Calamity Rose", kind: "ai", personality: "gambler" });
  expect(seats[1].name).toBe("Dusty Vane");
  expect(seatsFor(equip(p, "foe.rose"))[3].name).toBe("Lucky Pearl");
});

test("a stored purse reads back; junk and unknown items are dropped, free items always owned", () => {
  const p = buy(buy(rich, "avatar.cowgirl"), "foe.kid");
  expect(parsePurse(serializePurse(p))).toEqual(p);
  expect(parsePurse("not json")).toEqual(EMPTY_PURSE);
  const odd = parsePurse(JSON.stringify({ balance: -5, owned: ["deck.nope", 7], equipped: { deck: "deck.goldrush", bling: ["bling.star"] } }));
  expect(odd.balance).toBe(0);
  expect(odd.owned).toEqual(EMPTY_PURSE.owned);
  expect(odd.equipped).toEqual(EMPTY_PURSE.equipped);
});
