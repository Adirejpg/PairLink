// Move validation and hints (SPEC §4, §9). Shared by the API routes and the tests.
import { type PairGraph, bfs, hasEdge, phraseFor, wordCandidates } from "./graph";
import { isSingleHebrewWord, wordKey } from "./normalize";

export type MoveError =
  | "not_single_word"
  | "unknown_word"
  | "already_in_chain"
  | "start_word_used"
  | "no_pair"
  | "bad_chain";

export interface Link {
  word: string; // display form
  linkedTo: string; // display form of the chain word it pairs with
  phrase: string;
}

export type MoveResult =
  | { ok: true; link: Link; solved: boolean }
  | { ok: false; error: MoveError };

/** Chain words the next word may pair with: the start word for the first move, then everything else. */
function eligible(chainKeys: string[]): string[] {
  return chainKeys.length === 1 ? [chainKeys[0]] : chainKeys.slice(1);
}

/** Validates one move against a chain given as display words, start word first. */
export function validateMove(g: PairGraph, chain: string[], input: string, target: string): MoveResult {
  const chainKeys = chain.map(wordKey);
  if (chainKeys.length === 0 || !chainKeys.every((k) => g.adj.has(k))) return { ok: false, error: "bad_chain" };
  if (!isSingleHebrewWord(input)) return { ok: false, error: "not_single_word" };
  const candidates = wordCandidates(g, input);
  if (candidates.length === 0) return { ok: false, error: "unknown_word" };
  // A typed form can stand for more than one word (חשמלי is a word, and also חשמל in "רכב
  // חשמלי"): take the first meaning that makes a legal move, else report the first one's problem.
  let firstError: MoveError | null = null;
  for (const w of candidates) {
    if (chainKeys.includes(w)) {
      firstError ??= "already_in_chain";
      continue;
    }
    // Prefer the most recently added word, so the chain reads naturally.
    const partner = [...eligible(chainKeys)].reverse().find((c) => hasEdge(g, c, w));
    if (!partner) {
      const onlyStart = chainKeys.length > 1 && hasEdge(g, chainKeys[0], w);
      firstError ??= onlyStart ? "start_word_used" : "no_pair";
      continue;
    }
    return {
      ok: true,
      link: { word: g.display.get(w)!, linkedTo: g.display.get(partner)!, phrase: phraseFor(g, partner, w)! },
      solved: w === wordKey(target),
    };
  }
  return { ok: false, error: firstError ?? "no_pair" };
}

/** Replays a whole chain; true when every word after the start is a legal move. */
export function isValidChain(g: PairGraph, chain: string[], target: string): boolean {
  for (let i = 1; i < chain.length; i++) {
    const r = validateMove(g, chain.slice(0, i), chain[i], target);
    if (!r.ok) return false;
    if (r.solved && i !== chain.length - 1) return false;
  }
  return chain.length > 0 && g.adj.has(wordKey(chain[0]));
}

/**
 * The next word on a shortest route from the current chain to the target, or null when the
 * target is already in the chain or unreachable. The hint shows its first letter only.
 */
export function nextWordHint(g: PairGraph, chain: string[], target: string): string | null {
  const chainKeys = chain.map(wordKey);
  const t = wordKey(target);
  if (chainKeys.includes(t)) return null;
  const start = chainKeys[0];
  const { dist } = bfs(g, [t], new Set([start]));
  let best: string | null = null;
  for (const c of eligible(chainKeys)) {
    for (const n of g.adj.get(c) ?? []) {
      if (chainKeys.includes(n) || !dist.has(n)) continue;
      if (best === null || dist.get(n)! < dist.get(best)! || (dist.get(n) === dist.get(best) && n < best)) best = n;
    }
  }
  return best === null ? null : g.display.get(best)!;
}

/**
 * A shortest way to finish from the current chain: the words to add, in order, each with the
 * chain word it pairs with. Empty when the target is already in the chain, null when no route
 * exists (the puzzle invariant means that should not happen for a scheduled puzzle).
 * Every step follows the move rules: the first move pairs with the start word, later moves pair
 * with any chain word except the start, and no word is used twice.
 */
export function shortestRoute(g: PairGraph, chain: string[], target: string): Link[] | null {
  const chainKeys = chain.map(wordKey);
  const t = wordKey(target);
  if (chainKeys.length === 0 || !g.adj.has(t)) return null;
  if (chainKeys.includes(t)) return [];
  const start = chainKeys[0];
  // Before the first move the search starts from the start word; after it, from every other chain
  // word, and the start word is off limits. Chain words are sources, so no route passes through them.
  const sources = eligible(chainKeys);
  const blocked = chainKeys.length === 1 ? new Set<string>() : new Set([start]);
  const { parent } = bfs(g, sources, blocked);
  if (!parent.has(t)) return null;
  const route: Link[] = [];
  for (let cur = t; parent.get(cur) != null; cur = parent.get(cur)!) {
    const from = parent.get(cur)!;
    route.push({ word: g.display.get(cur)!, linkedTo: g.display.get(from)!, phrase: phraseFor(g, from, cur)! });
  }
  return route.reverse();
}
