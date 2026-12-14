import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { type Puzzle, parseAliases, parsePairs } from "@/src/lib/data";
import { desiredPar, extendSchedule } from "@/src/lib/generate";
import { buildGraph, checkPuzzle } from "@/src/lib/graph";
import { wordKey } from "@/src/lib/normalize";

const DATA = path.join(__dirname, "..", "data");
const pairs = parsePairs(readFileSync(path.join(DATA, "pairs.csv"), "utf8"));
const graph = buildGraph(pairs, parseAliases(readFileSync(path.join(DATA, "aliases.csv"), "utf8")));
const puzzles = JSON.parse(readFileSync(path.join(DATA, "puzzles.json"), "utf8")) as Puzzle[];

describe("shipped data", () => {
  it("contains the SPEC seed pairs", () => {
    for (const phrase of ["בית ספר", "בית חולים", "כוס קפה", "כדור רגל", "ארוחת בוקר", "תחנת רכבת"]) {
      expect(pairs.some((p) => p.phrase === phrase && p.status === "approved")).toBe(true);
    }
  });

  it("keeps every scheduled puzzle winnable with the stored par and solution", () => {
    for (const p of puzzles) {
      const c = checkPuzzle(graph, wordKey(p.start), wordKey(p.target));
      expect(c.winnable, `puzzle #${p.number}`).toBe(true);
      expect(c.par, `puzzle #${p.number}`).toBe(p.par);
      expect(p.solution[0]).toBe(p.start);
      expect(p.solution.at(-1)).toBe(p.target);
    }
  });
});

describe("generator", () => {
  it("is deterministic and never changes existing puzzles", () => {
    const a = extendSchedule(graph, [], 10, "2030-01-06");
    const b = extendSchedule(graph, [], 10, "2030-01-06");
    expect(a).toEqual(b);
    const extended = extendSchedule(graph, a.slice(0, 5), 5, "2030-01-06");
    expect(extended.slice(0, 5)).toEqual(a.slice(0, 5));
    expect(extended.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("aims for harder puzzles toward the weekend", () => {
    expect(desiredPar("2030-01-06")).toBe(3); // Sunday
    expect(desiredPar("2030-01-08")).toBe(3); // Tuesday
    expect(desiredPar("2030-01-09")).toBe(4); // Wednesday
    expect(desiredPar("2030-01-11")).toBe(5); // Friday
  });
});
