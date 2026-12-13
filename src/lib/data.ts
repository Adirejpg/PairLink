// Parsing of the data files. Pure functions: no file system access here (see load.ts).
import { wordKey } from "./normalize";

export type PairStatus = "candidate" | "approved" | "rejected";

export interface Pair {
  id: string;
  first: string; // base form
  second: string; // base form
  phrase: string; // display form, e.g. "ארוחת בוקר"
  status: PairStatus;
  source: string;
}

export interface Alias {
  alias: string;
  base: string;
  note: string;
}

export interface Puzzle {
  number: number;
  date: string; // YYYY-MM-DD, Asia/Jerusalem calendar day
  start: string;
  target: string;
  par: number;
  solution: string[]; // start ... target, one shortest solution
}

export const PAIR_COLUMNS = ["id", "first", "second", "phrase", "status", "source"] as const;
export const ALIAS_COLUMNS = ["alias", "base", "note"] as const;

/** Minimal CSV: fields may not contain commas, quotes or line breaks (validate-data enforces it). */
export function parseCsv(text: string, columns: readonly string[]): Record<string, string>[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return [];
  const header = lines[0].split(",").map((h) => h.trim());
  if (header.join(",") !== columns.join(",")) {
    throw new Error(`Unexpected CSV header "${header.join(",")}", expected "${columns.join(",")}"`);
  }
  return lines.slice(1).map((line, i) => {
    const cells = line.split(",");
    if (cells.length !== columns.length) {
      throw new Error(`Line ${i + 2}: expected ${columns.length} fields, got ${cells.length}`);
    }
    return Object.fromEntries(columns.map((c, j) => [c, cells[j].trim()]));
  });
}

export function parsePairs(text: string): Pair[] {
  return parseCsv(text, PAIR_COLUMNS).map((r) => ({
    id: r.id,
    first: r.first,
    second: r.second,
    phrase: r.phrase,
    status: r.status as PairStatus,
    source: r.source,
  }));
}

export function parseAliases(text: string): Alias[] {
  return parseCsv(text, ALIAS_COLUMNS).map((r) => ({ alias: r.alias, base: r.base, note: r.note }));
}

export function serializePairs(pairs: Pair[]): string {
  const rows = [...pairs].sort((a, b) => a.id.localeCompare(b.id));
  return [PAIR_COLUMNS.join(","), ...rows.map((p) => PAIR_COLUMNS.map((c) => p[c]).join(","))].join("\n") + "\n";
}

/**
 * Aliases implied by display phrases: when the phrase spells a word differently from its
 * base form (construct state "ארוחת" for "ארוחה", article "הארץ" for "ארץ"), the player may
 * type either spelling.
 */
export function impliedAliases(pairs: Pair[]): Alias[] {
  const out: Alias[] = [];
  for (const p of pairs) {
    if (p.status !== "approved") continue;
    const [t1, t2] = p.phrase.split(" ");
    if (t1 && wordKey(t1) !== wordKey(p.first)) out.push({ alias: t1, base: p.first, note: `from ${p.id}` });
    if (t2 && wordKey(t2) !== wordKey(p.second)) out.push({ alias: t2, base: p.second, note: `from ${p.id}` });
  }
  return out;
}
