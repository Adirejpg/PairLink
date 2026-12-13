// The data file the browser loads (built by scripts/build-client-data.ts).
import type { Pair, Puzzle } from "./data";
import { type PairGraph, buildGraph } from "./graph";

export interface GameData {
  pairs: [first: string, second: string, phrase: string][];
  aliases: [alias: string, base: string][];
  puzzles: Puzzle[];
  wiktionary: boolean;
}

export function graphFromGameData(d: GameData): PairGraph {
  const pairs: Pair[] = d.pairs.map(([first, second, phrase], i) => ({
    id: `c_${i}`,
    first,
    second,
    phrase,
    status: "approved",
    source: "",
  }));
  return buildGraph(
    pairs,
    d.aliases.map(([alias, base]) => ({ alias, base, note: "" })),
  );
}
