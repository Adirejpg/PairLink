import { describe, expect, it } from "vitest";
import type { Pair } from "@/src/lib/data";
import { isValidChain, nextWordHint, shortestRoute, validateMove } from "@/src/lib/game";
import { buildGraph, checkPuzzle } from "@/src/lib/graph";
import { wordKey } from "@/src/lib/normalize";

let n = 0;
const pair = (phrase: string, first?: string, second?: string): Pair => {
  const [a, b] = phrase.split(" ");
  return { id: `p_${String(++n).padStart(5, "0")}`, first: first ?? a, second: second ?? b, phrase, status: "approved", source: "test" };
};

// SPEC §4.1 example plus a few branches.
const g = buildGraph([
  pair("כוס קפה"),
  pair("כוס מים"),
  pair("בית קפה"),
  pair("בית חולים"),
  pair("בית ספר"),
  pair("ספר תורה"),
  pair("בקבוק מים"),
  pair("בקבוק יין"),
  pair("כוס יין"),
  pair("יין בית"),
  pair("ארוחת בוקר", "ארוחה", "בוקר"),
  pair("בוקר טוב"),
  pair("יום טוב"),
]);

describe("validateMove", () => {
  it("plays the SPEC example: כוס → קפה → בית → חולים", () => {
    const m1 = validateMove(g, ["כוס"], "קפה", "חולים");
    expect(m1).toEqual({ ok: true, solved: false, link: { word: "קפה", linkedTo: "כוס", phrase: "כוס קפה" } });
    // either order: בית comes first in בית קפה
    const m2 = validateMove(g, ["כוס", "קפה"], "בית", "חולים");
    expect(m2.ok && m2.link.phrase).toBe("בית קפה");
    const m3 = validateMove(g, ["כוס", "קפה", "בית"], "חולים", "חולים");
    expect(m3.ok && m3.solved).toBe(true);
  });

  it("lets the first move connect only to the start word", () => {
    expect(validateMove(g, ["כוס"], "בית", "חולים")).toEqual({ ok: false, error: "no_pair" });
  });

  it("does not extend from the start word after the first move", () => {
    expect(validateMove(g, ["כוס", "קפה"], "מים", "חולים")).toEqual({ ok: false, error: "start_word_used" });
  });

  it("branches from any non-start word", () => {
    const r = validateMove(g, ["כוס", "קפה", "בית", "ספר"], "חולים", "חולים");
    expect(r.ok && r.link.linkedTo).toBe("בית");
  });

  it("rejects repeats, unknown words and multi-word input", () => {
    expect(validateMove(g, ["כוס", "קפה"], "קפה", "חולים")).toEqual({ ok: false, error: "already_in_chain" });
    expect(validateMove(g, ["כוס", "קפה"], "כוס", "חולים")).toEqual({ ok: false, error: "already_in_chain" });
    expect(validateMove(g, ["כוס"], "מחשב", "חולים")).toEqual({ ok: false, error: "unknown_word" });
    expect(validateMove(g, ["כוס"], "בית קפה", "חולים")).toEqual({ ok: false, error: "not_single_word" });
  });

  it("accepts the construct form as an alias of the base word", () => {
    const g2 = buildGraph([pair("ארוחת בוקר", "ארוחה", "בוקר"), pair("בוקר טוב"), pair("ארוחת ערב", "ארוחה", "ערב")]);
    const r = validateMove(g2, ["טוב", "בוקר"], "ארוחת", "ערב");
    expect(r.ok && r.link).toEqual({ word: "ארוחה", linkedTo: "בוקר", phrase: "ארוחת בוקר" });
  });

  it("ignores niqqud and final-letter differences", () => {
    const r = validateMove(g, ["כוס"], "קָפֶה", "חולים");
    expect(r.ok).toBe(true);
  });
});

describe("isValidChain", () => {
  it("replays a legal chain and rejects an illegal one", () => {
    expect(isValidChain(g, ["כוס", "קפה", "בית"], "חולים")).toBe(true);
    expect(isValidChain(g, ["כוס", "קפה", "מים"], "חולים")).toBe(false);
  });
});

describe("checkPuzzle (SPEC §6 invariant)", () => {
  it("is winnable when every first move reaches the target without the start word", () => {
    const c = checkPuzzle(g, wordKey("כוס"), wordKey("חולים"));
    expect(c.winnable).toBe(true);
    expect(c.par).toBe(3);
    expect(c.solution).toEqual(["כוס", "יין", "בית", "חולים"].map(wordKey)); // ties break by word order
  });

  it("is not winnable when a first move is a dead end", () => {
    const g2 = buildGraph([pair("כוס קפה"), pair("כוס תה"), pair("בית קפה"), pair("בית חולים")]);
    const c = checkPuzzle(g2, wordKey("כוס"), wordKey("חולים"));
    expect(c.winnable).toBe(false);
    expect(c.strandedFirstMoves).toEqual([wordKey("תה")]);
  });
});

describe("nextWordHint", () => {
  it("points along a shortest route", () => {
    expect(["קפה", "יין"]).toContain(nextWordHint(g, ["כוס"], "חולים"));
    expect(nextWordHint(g, ["כוס", "קפה"], "חולים")).toBe("בית");
  });

  it("returns null once the target is in the chain", () => {
    expect(nextWordHint(g, ["כוס", "קפה", "בית", "חולים"], "חולים")).toBeNull();
  });
});

describe("adjective forms", () => {
  // "רכב חשמלי" links רכב to חשמל: the adjective form is accepted as the noun.
  const eg = buildGraph([pair("רכב חשמלי", "רכב", "חשמל"), pair("חברת חשמל", "חברה", "חשמל")]);
  it("accepts the adjective as the noun it comes from", () => {
    const r = validateMove(eg, ["רכב"], "חשמלי", "חשמל");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.link.word).toBe("חשמל");
      expect(r.link.phrase).toBe("רכב חשמלי");
      expect(r.solved).toBe(true);
    }
  });
  it("still works when the adjective is also a word of its own", () => {
    const g2 = buildGraph([
      pair("רכב חשמלי", "רכב", "חשמל"),
      pair("חברת חשמל", "חברה", "חשמל"),
      pair("זרם חשמלי"),
      pair("זרם מים"),
    ]);
    const r = validateMove(g2, ["רכב"], "חשמלי", "חשמל");
    expect(r.ok && r.link.word).toBe("חשמל");
    const r2 = validateMove(g2, ["מים", "זרם"], "חשמלי", "חשמל");
    expect(r2.ok && r2.link.word).toBe("חשמלי");
  });
});

describe("shortestRoute", () => {
  it("gives the whole shortest way from the start", () => {
    // כוס → קפה → בית → חולים and כוס → יין → בית → חולים are both 3 steps.
    const r = shortestRoute(g, ["כוס"], "חולים")!;
    expect(r).toHaveLength(3);
    expect(r[0].linkedTo).toBe("כוס");
    expect(r[2]).toEqual({ word: "חולים", linkedTo: "בית", phrase: "בית חולים" });
    expect(isValidChain(g, ["כוס", ...r.map((l) => l.word)], "חולים")).toBe(true);
  });

  it("starts from wherever the chain is now, using any word but the start", () => {
    // Down the יין branch: כוס → יין → בקבוק. Shortest from here goes יין → בית → חולים.
    const r = shortestRoute(g, ["כוס", "יין", "בקבוק"], "חולים");
    expect(r?.map((l) => [l.linkedTo, l.word])).toEqual([
      ["יין", "בית"],
      ["בית", "חולים"],
    ]);
  });

  it("never routes back through the start word", () => {
    // From כוס → מים → בקבוק the way via כוס קפה is closed; it must go בקבוק → יין → בית → חולים.
    const r = shortestRoute(g, ["כוס", "מים", "בקבוק"], "חולים");
    expect(r?.map((l) => l.word)).toEqual(["יין", "בית", "חולים"]);
    expect(r?.some((l) => l.linkedTo === "כוס")).toBe(false);
  });

  it("is a legal chain when played out", () => {
    const chain = ["כוס", "מים"];
    const r = shortestRoute(g, chain, "תורה")!;
    expect(isValidChain(g, [...chain, ...r.map((l) => l.word)], "תורה")).toBe(true);
  });

  it("is empty once solved and null when there is no way", () => {
    expect(shortestRoute(g, ["כוס", "קפה", "בית", "חולים"], "חולים")).toEqual([]);
    expect(shortestRoute(g, ["כוס"], "טוב")).toBeNull();
  });
});

describe("countShortestRoutes", () => {
  it("counts every shortest solution and none through the start word", async () => {
    const { buildGraph, countShortestRoutes } = await import("@/src/lib/graph");
    const mk = (id: string, a: string, b: string) => ({ id, first: a, second: b, phrase: `${a} ${b}`, status: "approved" as const, source: "t" });
    // start א: two first moves (ב, ג) both reach ד, which reaches the target ה. A shortcut back
    // through the start (ו–א–ה) must not count.
    const g = buildGraph([mk("p_1", "א", "ב"), mk("p_2", "א", "ג"), mk("p_3", "ב", "ד"), mk("p_4", "ג", "ד"), mk("p_5", "ד", "ה"), mk("p_6", "ב", "ז"), mk("p_7", "ז", "ה")], []);
    expect(countShortestRoutes(g, "א", "ה", 3)).toBe(3); // א-ב-ד-ה, א-ג-ד-ה, א-ב-ז-ה
    expect(countShortestRoutes(g, "א", "ה", 2)).toBe(0);
  });
});
