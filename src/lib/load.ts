// Server-side loading of the data files. Cached for the life of the process.
import { readFileSync } from "node:fs";
import path from "node:path";
import { type Puzzle, parseAliases, parsePairs } from "./data";
import { type PairGraph, buildGraph } from "./graph";

const DATA_DIR = path.join(process.cwd(), "data");

let graph: PairGraph | null = null;
let puzzles: Puzzle[] | null = null;

export function loadGraph(): PairGraph {
  if (!graph) {
    const pairs = parsePairs(readFileSync(path.join(DATA_DIR, "pairs.csv"), "utf8"));
    const aliases = parseAliases(readFileSync(path.join(DATA_DIR, "aliases.csv"), "utf8"));
    graph = buildGraph(pairs, aliases);
  }
  return graph;
}

export function loadPuzzles(): Puzzle[] {
  if (!puzzles) {
    puzzles = JSON.parse(readFileSync(path.join(DATA_DIR, "puzzles.json"), "utf8")) as Puzzle[];
  }
  return puzzles;
}

export function puzzleForDate(date: string): Puzzle | null {
  return loadPuzzles().find((p) => p.date === date) ?? null;
}

export function usesWiktionaryData(): boolean {
  return [...loadGraph().edges.values()].some((p) => p.source === "hewiktionary");
}
