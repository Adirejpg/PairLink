// Writes public/data/game.json: the approved pairs, extra aliases and the puzzle schedule,
// for the static site (GitHub Pages has no server, so moves are checked in the browser).
// Runs automatically before `pnpm dev` and `pnpm build`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { GameData } from "../src/lib/client-data";
import { type Puzzle, parseAliases, parsePairs } from "../src/lib/data";

const DATA = path.join(process.cwd(), "data");
const pairs = parsePairs(readFileSync(path.join(DATA, "pairs.csv"), "utf8")).filter((p) => p.status === "approved");
const aliases = parseAliases(readFileSync(path.join(DATA, "aliases.csv"), "utf8"));
const puzzles = JSON.parse(readFileSync(path.join(DATA, "puzzles.json"), "utf8")) as Puzzle[];

const out: GameData = {
  pairs: pairs.map((p) => [p.first, p.second, p.phrase]),
  aliases: aliases.map((a) => [a.alias, a.base]),
  puzzles,
  wiktionary: pairs.some((p) => p.source === "hewiktionary"),
};
mkdirSync(path.join(process.cwd(), "public", "data"), { recursive: true });
writeFileSync(path.join(process.cwd(), "public", "data", "game.json"), JSON.stringify(out));
console.log(`public/data/game.json: ${out.pairs.length} pairs, ${out.puzzles.length} puzzles`);
