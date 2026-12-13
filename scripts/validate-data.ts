// Checks the data files. Exits non-zero on any error. Run in CI and before every data change.
//   pnpm data:validate
import { readFileSync } from "node:fs";
import path from "node:path";
import { type Puzzle, impliedAliases, parseAliases, parsePairs } from "../src/lib/data";
import { gameDate } from "../src/lib/dates";
import { buildGraph, checkPuzzle, edgeId } from "../src/lib/graph";
import { isSingleHebrewWord, wordKey } from "../src/lib/normalize";

const DATA = path.join(process.cwd(), "data");
const errors: string[] = [];
const warnings: string[] = [];

const pairsText = readFileSync(path.join(DATA, "pairs.csv"), "utf8");
const aliasesText = readFileSync(path.join(DATA, "aliases.csv"), "utf8");
for (const [name, text] of [["pairs.csv", pairsText], ["aliases.csv", aliasesText]] as const) {
  if (text.startsWith("﻿")) errors.push(`${name}: remove the byte-order mark`);
  if (/["]/.test(text)) errors.push(`${name}: ASCII double quotes are not allowed (use ״ for gershayim)`);
}

const pairs = parsePairs(pairsText);
const aliases = parseAliases(aliasesText);

// Pairs
const ids = new Set<string>();
const edges = new Map<string, string>();
let lastId = "";
for (const p of pairs) {
  const where = `pairs.csv ${p.id}`;
  if (!/^p_\d{5,}$/.test(p.id)) errors.push(`${where}: bad id`);
  if (ids.has(p.id)) errors.push(`${where}: duplicate id`);
  ids.add(p.id);
  if (p.id < lastId) errors.push(`${where}: rows must be sorted by id`);
  lastId = p.id;
  if (!["candidate", "approved", "rejected"].includes(p.status)) errors.push(`${where}: bad status "${p.status}"`);
  if (!p.source) errors.push(`${where}: source is required`);
  if (!isSingleHebrewWord(p.first) || !isSingleHebrewWord(p.second)) errors.push(`${where}: words must be single Hebrew words`);
  const tokens = p.phrase.split(" ");
  if (tokens.length !== 2 || !tokens.every(isSingleHebrewWord)) errors.push(`${where}: phrase must be two Hebrew words`);
  if (wordKey(p.first) === wordKey(p.second)) errors.push(`${where}: a word cannot pair with itself`);
  if (p.status === "approved") {
    const e = edgeId(wordKey(p.first), wordKey(p.second));
    if (edges.has(e)) errors.push(`${where}: same pair as ${edges.get(e)} (order does not matter)`);
    edges.set(e, p.id);
  }
}

// Aliases: must not collide with real words or point to two bases
const graph = buildGraph(pairs, aliases);
const aliasTarget = new Map<string, string>();
for (const a of [...impliedAliases(pairs), ...aliases]) {
  const ak = wordKey(a.alias);
  const bk = wordKey(a.base);
  if (!graph.adj.has(bk)) errors.push(`alias ${a.alias}: base word ${a.base} is not in any approved pair`);
  if (graph.adj.has(ak)) {
    warnings.push(`alias ${a.alias} (${a.note}) is also a word of its own; typing it means the word, not ${a.base}`);
    continue;
  }
  const prev = aliasTarget.get(ak);
  // The game tries each meaning in turn, so this is only worth a look.
  if (prev && prev !== bk) warnings.push(`alias ${a.alias} points to two words: ${graph.display.get(prev)} and ${a.base}`);
  aliasTarget.set(ak, bk);
}

// Puzzles: future ones must satisfy the winnability invariant
const puzzles = JSON.parse(readFileSync(path.join(DATA, "puzzles.json"), "utf8")) as Puzzle[];
const today = gameDate();
puzzles.forEach((p, i) => {
  if (p.number !== i + 1) errors.push(`puzzle ${p.date}: number ${p.number}, expected ${i + 1}`);
  if (i > 0 && p.date <= puzzles[i - 1].date) errors.push(`puzzle ${p.date}: dates must increase by day`);
  const check = checkPuzzle(graph, wordKey(p.start), wordKey(p.target));
  const problem = !check.winnable
    ? `not winnable (stranded first moves: ${check.strandedFirstMoves.map((k) => graph.display.get(k)).join(", ") || "none"})`
    : check.par !== p.par
      ? `par is now ${check.par}, file says ${p.par}`
      : null;
  // Today's puzzle is already being played, so a problem there is a warning: it can't be changed now.
  if (problem) (p.date > today ? errors : warnings).push(`puzzle #${p.number} ${p.date}: ${problem}`);
});
const future = puzzles.filter((p) => p.date >= today).length;
if (future < 14) warnings.push(`only ${future} puzzles left from today; run pnpm puzzles:generate`);

const approved = pairs.filter((p) => p.status === "approved").length;
console.log(`pairs: ${pairs.length} (${approved} approved), words: ${graph.adj.size}, puzzles: ${puzzles.length} (${future} from ${today})`);
for (const w of warnings) console.warn(`warning: ${w}`);
for (const e of errors) console.error(`error: ${e}`);
if (errors.length) {
  console.error(`\n${errors.length} error(s)`);
  process.exit(1);
}
console.log("data OK");
