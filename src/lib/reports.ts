// Turns "missing pair" reports (GitHub issues filed from the in-game link) into pair changes.
// Pure logic: scripts/add-reported-pairs.ts does the file and GitHub work. Report text is
// untrusted input from anyone, so it is only ever parsed as data, and every change it leads
// to goes to a pull request that a person merges.
import type { Pair } from "./data";
import { edgeId } from "./graph";
import { clean, isSingleHebrewWord, wordKey } from "./normalize";

export interface ReportIssue {
  number: number;
  body: string | null;
}

export interface ParsedReport {
  phrase: string;
  typed: string;
  chain: string[];
}

export type Outcome =
  | { kind: "added"; pair: Pair; note?: string }
  | { kind: "approved"; pair: Pair }
  | { kind: "present"; pair: Pair }
  | { kind: "rejected-before"; pair: Pair }
  | { kind: "invalid"; reason: string };

/** Reads the fields of the issue form (.github/ISSUE_TEMPLATE/missing-pair.yml). */
export function parseReport(body: string | null): ParsedReport {
  const fields = new Map<string, string>();
  const parts = (body ?? "").replace(/\r\n/g, "\n").split(/^###\s+/m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const label = (nl === -1 ? part : part.slice(0, nl)).trim();
    const value = (nl === -1 ? "" : part.slice(nl + 1)).trim();
    fields.set(label, value === "_No response_" ? "" : value);
  }
  const get = (prefix: string) => [...fields].find(([k]) => k.startsWith(prefix))?.[1] ?? "";
  return {
    phrase: get("הצירוף"),
    typed: get("המילה שהקלדתי"),
    chain: get("השרשרת")
      .split(/[·,،\n]+/)
      .map((w) => tidy(w))
      .filter(Boolean),
  };
}

/** Cleans one word or phrase: marks, hyphens and maqaf become spaces, edge punctuation goes. */
export function tidy(raw: string): string {
  return clean(raw)
    .replace(/[\-‐-―־]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[^א-ת]+|[^א-ת׳]+$/g, ""))
    .filter(Boolean)
    .join(" ");
}

/**
 * The base word behind a phrase token, using the player's chain: the phrase may spell a chain
 * word in construct state (הפסקה → הפסקת) or with the article (ארץ → הארץ).
 */
export function baseFor(token: string, words: string[]): string {
  const t = wordKey(token);
  for (const w of words) {
    const k = wordKey(w);
    if (k === t) return w;
  }
  for (const w of words) {
    const k = wordKey(w);
    if ((k.endsWith("ה") && t === k.slice(0, -1) + "ת") || t === "ה" + k) return w;
  }
  return token;
}

/** Works out what one report changes in pairs (which it mutates), and why. */
export function applyReport(report: ParsedReport, pairs: Pair[], source: string): Outcome {
  const phrase = tidy(report.phrase);
  const tokens = phrase.split(" ").filter(Boolean);
  if (tokens.length !== 2) return { kind: "invalid", reason: "the phrase is not two words" };
  if (!tokens.every(isSingleHebrewWord)) return { kind: "invalid", reason: "the phrase is not two Hebrew words" };
  const known = [...report.chain, tidy(report.typed)].filter((w) => w && isSingleHebrewWord(w));
  const first = baseFor(tokens[0], known);
  const second = baseFor(tokens[1], known);
  if (wordKey(first) === wordKey(second)) return { kind: "invalid", reason: "both words are the same" };

  const e = edgeId(wordKey(first), wordKey(second));
  const same = pairs.filter((p) => edgeId(wordKey(p.first), wordKey(p.second)) === e);
  const approved = same.find((p) => p.status === "approved");
  if (approved) return { kind: "present", pair: approved };
  const candidate = same.find((p) => p.status === "candidate");
  if (candidate) {
    candidate.status = "approved";
    return { kind: "approved", pair: candidate };
  }
  const rejected = same.find((p) => p.status === "rejected");
  if (rejected) return { kind: "rejected-before", pair: rejected };

  const next = Math.max(0, ...pairs.map((p) => Number(p.id.slice(2)) || 0)) + 1;
  const pair: Pair = { id: `p_${String(next).padStart(5, "0")}`, first, second, phrase, status: "approved", source };
  pairs.push(pair);
  const graphWords = new Set(pairs.flatMap((p) => (p.status === "approved" && p !== pair ? [wordKey(p.first), wordKey(p.second)] : [])));
  const fresh = [first, second].filter((w) => !graphWords.has(wordKey(w)));
  return fresh.length
    ? { kind: "added", pair, note: `new word${fresh.length > 1 ? "s" : ""} in the game: ${fresh.join(", ")}` }
    : { kind: "added", pair };
}
