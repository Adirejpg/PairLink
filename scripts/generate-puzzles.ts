// Appends daily puzzles to data/puzzles.json. Never changes existing puzzles.
//   pnpm puzzles:generate            # add 90 days
//   pnpm puzzles:generate 365        # add 365 days
//   pnpm puzzles:generate 30 2026-12-13   # first date, only used when the file is empty
//   pnpm puzzles:generate 90 --regenerate-future
//       drops puzzles after today (game time zone) and builds them again, e.g. after a big
//       data import. Today's and past puzzles are kept as they are.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Puzzle, parseAliases, parsePairs } from "../src/lib/data";
import { gameDate } from "../src/lib/dates";
import { extendSchedule } from "../src/lib/generate";
import { buildGraph } from "../src/lib/graph";
import { wordKey } from "../src/lib/normalize";

const DATA = path.join(process.cwd(), "data");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const regenerate = process.argv.includes("--regenerate-future");
const days = Number(args[0] ?? 90);
const firstDate = args[1] ?? gameDate();
if (!Number.isInteger(days) || days < 1) throw new Error("days must be a positive whole number");

const pairs = parsePairs(readFileSync(path.join(DATA, "pairs.csv"), "utf8"));
const graph = buildGraph(pairs, parseAliases(readFileSync(path.join(DATA, "aliases.csv"), "utf8")));
// Everyday words: those in the hand-checked pairs. Imported pairs add moves, not puzzle words.
const core = new Set(
  pairs.filter((p) => p.status === "approved" && p.source !== "hewiktionary").flatMap((p) => [wordKey(p.first), wordKey(p.second)]),
);
const file = path.join(DATA, "puzzles.json");
const onFile: Puzzle[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
const today = gameDate();
const existing = regenerate ? onFile.filter((p) => p.date <= today) : onFile;
if (regenerate) console.log(`kept ${existing.length} published puzzles, dropped ${onFile.length - existing.length} future ones`);
const all = extendSchedule(graph, existing, days, firstDate, core);
writeFileSync(file, JSON.stringify(all, null, 2) + "\n");

const added = all.slice(existing.length);
const pars = added.reduce<Record<number, number>>((acc, p) => ({ ...acc, [p.par]: (acc[p.par] ?? 0) + 1 }), {});
console.log(`added ${added.length} puzzles (${added[0]?.date} to ${added.at(-1)?.date}); par counts: ${JSON.stringify(pars)}`);
