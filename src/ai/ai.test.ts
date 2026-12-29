/**
 * The AI's contracts: personalities resolve, chooseMove only ever returns a legal move (or a
 * pass when following), the evaluation helpers say what they mean.
 */
import { describe, expect, test } from "vitest";
import { type Card, mulberry32, parseCards } from "../engine/cards";
import { classify } from "../engine/combos";
import { deal, reduce } from "../engine/reducer";
import { DEFAULT_RULES } from "../engine/rules";
import { publicView } from "../engine/state";
import { aiTurn } from "./aiTurn";
import { type Difficulty, chooseMove } from "./choose";
import { controlSpend, goOutRisk, unbeatable, unseenList } from "./evaluate";
import { getPersonality } from "./getPersonality";
import { lookahead } from "./lookahead";
import { legalMoves } from "./moves";
import { clearPartitionCache, partitionCount } from "./partition";
import { PERSONALITIES } from "./personalities";

const R = DEFAULT_RULES;
const SEATS = [
  { name: "A", kind: "ai" as const, personality: "marshal" },
  { name: "B", kind: "ai" as const, personality: "outlaw" },
  { name: "C", kind: "ai" as const, personality: "gambler" },
  { name: "D", kind: "ai" as const, personality: "marshal" },
];

/** Card sharp's look-ahead makes these runs take ~8 s on a GitHub Actions runner (~2 s locally): above vitest's 5-s default. */
const SLOW_MS = 60_000;

describe("personalities", () => {
  test("getPersonality narrows the key and the portrait", () => {
    expect(() => getPersonality(undefined)).toThrow();
    expect(() => getPersonality("nope")).toThrow();
    const m = getPersonality("marshal");
    expect(m.portrait).toBe("p_marshal");
    expect(m.name).toBe("Marshal Cobb");
    expect(getPersonality("outlaw").portrait).toBe("p_outlaw");
    expect(getPersonality("gambler").portrait).toBe("p_gambler");
    expect(Object.keys(PERSONALITIES)).toEqual(["marshal", "outlaw", "gambler"]);
    for (const p of Object.values(PERSONALITIES)) {
      expect(p.barks.play.length).toBeGreaterThan(0);
      expect(p.barks.pass.length).toBeGreaterThan(0);
      expect(p.barks.win.length).toBeGreaterThan(0);
    }
  });
});

describe("chooseMove", () => {
  test("returns a legal move, or null only when following, at every difficulty", () => {
    clearPartitionCache();
    const rng = mulberry32(42);
    let positions = 0;
    for (let seed = 1; seed <= 100; seed++) {
      let g = deal(seed, R, SEATS);
      const k = Math.floor(rng() * 12);
      for (let i = 0; i < k && g.phase === "playing"; i++) g = reduce(g, aiTurn(g, g.turn, rng, "medium"));
      if (g.phase !== "playing") continue;
      const me = g.turn;
      const pub = publicView(g, me);
      const legal = legalMoves(g.players[me].hand, g.lastPlay, R, pub.need3D).map((m) => m.cards.join(","));
      for (const d of ["easy", "medium", "hard"] as Difficulty[]) {
        const mv = chooseMove(pub, g.players[me].hand, getPersonality(g.players[me].personality), R, rng, d);
        positions++;
        if (mv === null) expect(pub.lastPlay).not.toBeNull();
        else expect(legal).toContain(mv.cards.join(","));
      }
    }
    expect(positions).toBeGreaterThan(200);
  }, SLOW_MS);

  test("aiTurn wraps the answer as PLAY or PASS and refuses the human seat", () => {
    const g = deal(7, R, SEATS);
    const a = aiTurn(g, g.turn, mulberry32(1), "medium");
    expect(a.type).toBe("PLAY");
    expect(() => aiTurn(deal(7, R), 0, mulberry32(1), "medium")).toThrow(/not an AI/);
  });
});

describe("lookahead (Card sharp)", () => {
  // Me: the 2♠ and the 4♣ on an open lead; the three opponents hold fifteen middling cards
  // between them, and everything else has been played. The 2♠ first is a certain win: nothing
  // beats it, the trick clears back to me, and the 4♣ goes out. The 4♣ first hands them the lead.
  const hand = parseCards("4C 2S");
  const theirs = new Set<Card>(Array.from({ length: 15 }, (_, i) => 20 + i));
  const played = new Set<Card>();
  for (let v = 0; v < 52; v++) if (!theirs.has(v) && !hand.includes(v)) played.add(v);
  const pub = { me: 0, counts: [2, 5, 5, 5], lastPlay: null, passesInRow: 0, played, need3D: false };
  const low = classify(parseCards("4C"), R)!;
  const high = classify(parseCards("2S"), R)!;

  test("plays the line that wins the round outright", () => {
    expect(lookahead(pub, hand, [low, high], R, mulberry32(1))).toBe(high);
    expect(lookahead(pub, hand, [high, low], R, mulberry32(1))).toBe(high);
  });

  test("is deterministic for its rng, and a single option is returned untouched", () => {
    const a = lookahead(pub, hand, [low, high], R, mulberry32(9));
    const b = lookahead(pub, hand, [low, high], R, mulberry32(9));
    expect(a).toBe(b);
    expect(lookahead(pub, hand, [low], R, mulberry32(9))).toBe(low);
  });
});

describe("stopping a seat about to go out", () => {
  const pubOf = (hand: Card[], counts: number[], table: string | null) => ({ me: 0, counts: [hand.length, ...counts], lastPlay: table ? classify(parseCards(table), R) : null, passesInRow: 0, played: new Set<Card>(), need3D: false });
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

  test("following a single with a seat on one card: the highest single, whoever is playing", () => {
    const hand = parseCards("5C 7D 9H JS 2S");
    for (const who of Object.values(PERSONALITIES))
      for (const d of ["medium", "hard"] as Difficulty[])
        for (const s of seeds) expect(chooseMove(pubOf(hand, [1, 6, 6], "4D"), hand, who, R, mulberry32(s), d)?.cards).toEqual(parseCards("2S"));
  });

  test("leading with a seat on one card: a pair it cannot follow, else the highest single", () => {
    const pair = parseCards("4C 4D 9H");
    const singles = parseCards("4C 8D KH");
    for (const s of seeds) {
      expect(chooseMove(pubOf(pair, [1, 6, 6], null), pair, PERSONALITIES.gambler, R, mulberry32(s), "medium")?.type).toBe("pair");
      expect(chooseMove(pubOf(singles, [6, 1, 6], null), singles, PERSONALITIES.gambler, R, mulberry32(s), "medium")?.cards).toEqual(parseCards("KH"));
    }
  });

  test("goOutRisk: only a seat holding exactly as many cards as the play, only what beats it", () => {
    const five = classify(parseCards("5C"), R)!;
    const unseen = parseCards("3D 4D 6D 7D");
    expect(goOutRisk(five, pubOf([], [1, 6, 6], null), unseen)).toBe(0.5);
    expect(goOutRisk(five, pubOf([], [2, 6, 6], null), unseen)).toBe(0);
    expect(goOutRisk(classify(parseCards("5C 5D"), R)!, pubOf([], [2, 6, 6], null), parseCards("3D 3C 6D 6C"))).toBeCloseTo(1 / 6);
  });
});

describe("evaluation helpers", () => {
  test("partitionCount", () => {
    expect(partitionCount([], R)).toBe(0);
    expect(partitionCount(parseCards("3D 4C 5H 6S 7D"), R)).toBe(1);
    expect(partitionCount(parseCards("3D"), R)).toBe(1);
    expect(partitionCount(parseCards("3D 5C"), R)).toBe(2);
  });
  test("unbeatable counts what is still out there", () => {
    const all: Card[] = Array.from({ length: 51 }, (_, i) => i); // everything but the 2♠
    expect(unbeatable(classify(parseCards("2S"), R)!, all)).toBe(true);
    expect(unbeatable(classify(parseCards("3D 3C"), R)!, parseCards("4D 4C 9H"))).toBe(false);
    expect(unbeatable(classify(parseCards("3D 3C"), R)!, parseCards("4D 9H"))).toBe(true);
    expect(unbeatable(classify(parseCards("3D 4C 5H 6S 7D"), R)!, all)).toBe(false); // five-card hands are never counted
    expect(classify(parseCards("4D 4C 4H"), R)).toBeNull(); // three of a kind is not a play, so there is nothing to count
  });
  test("controlSpend and unseenList", () => {
    expect(controlSpend(classify(parseCards("2S"), R)!)).toBe(3);
    expect(controlSpend(classify(parseCards("AS AD"), R)!)).toBe(2);
    expect(controlSpend(classify(parseCards("9D"), R)!)).toBe(0);
    const g = deal(3, R, SEATS);
    const u = unseenList(publicView(g, 0), g.players[0].hand);
    expect(u).toHaveLength(39);
    expect(u.some((c) => g.players[0].hand.includes(c))).toBe(false);
  });
});
