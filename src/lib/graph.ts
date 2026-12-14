// The pair graph: one node per word (keyed by wordKey), one undirected edge per approved pair.
import { type Alias, type Pair, impliedAliases } from "./data";
import { wordKey } from "./normalize";

export interface PairGraph {
  /** key -> neighbour keys */
  adj: Map<string, Set<string>>;
  /** key -> base form as written in the data */
  display: Map<string, string>;
  /** alias key -> base key, for aliases that are not words of their own */
  aliases: Map<string, string>;
  /**
   * alias key -> every base key it can stand for, even when the alias is also a word of its own
   * (חשמלי is a word, but in "רכב חשמלי" it stands for חשמל).
   */
  forms: Map<string, Set<string>>;
  /** "a|b" (sorted keys) -> pair */
  edges: Map<string, Pair>;
}

export function edgeId(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function buildGraph(pairs: Pair[], extraAliases: Alias[] = []): PairGraph {
  const adj = new Map<string, Set<string>>();
  const display = new Map<string, string>();
  const edges = new Map<string, Pair>();
  const addNode = (w: string) => {
    const k = wordKey(w);
    if (!adj.has(k)) {
      adj.set(k, new Set());
      display.set(k, w);
    }
    return k;
  };
  for (const p of pairs) {
    if (p.status !== "approved") continue;
    const a = addNode(p.first);
    const b = addNode(p.second);
    if (a === b) continue;
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
    edges.set(edgeId(a, b), p);
  }
  const aliases = new Map<string, string>();
  const forms = new Map<string, Set<string>>();
  for (const al of [...impliedAliases(pairs), ...extraAliases]) {
    const ak = wordKey(al.alias);
    const bk = wordKey(al.base);
    if (!adj.has(bk) || ak === bk) continue;
    if (!forms.has(ak)) forms.set(ak, new Set());
    forms.get(ak)!.add(bk);
    // A real word always wins over an alias with the same spelling.
    if (!adj.has(ak)) aliases.set(ak, bk);
  }
  return { adj, display, aliases, edges, forms };
}

/** Resolves typed text to a word key, or null when the word is unknown. */
export function resolveWord(g: PairGraph, raw: string): string | null {
  const k = wordKey(raw);
  if (g.adj.has(k)) return k;
  return g.aliases.get(k) ?? null;
}

/** Every word key the typed text can mean: the word itself first, then the bases it is a form of. */
export function wordCandidates(g: PairGraph, raw: string): string[] {
  const k = wordKey(raw);
  const out = g.adj.has(k) ? [k] : [];
  for (const b of g.forms.get(k) ?? []) if (!out.includes(b)) out.push(b);
  return out;
}

export function hasEdge(g: PairGraph, a: string, b: string): boolean {
  return g.edges.has(edgeId(a, b));
}

export function phraseFor(g: PairGraph, a: string, b: string): string | null {
  return g.edges.get(edgeId(a, b))?.phrase ?? null;
}

/**
 * Breadth-first distances from `sources` to every reachable node, never entering `blocked`.
 * Also returns parents for path reconstruction.
 */
export function bfs(
  g: PairGraph,
  sources: Iterable<string>,
  blocked: Set<string> = new Set(),
): { dist: Map<string, number>; parent: Map<string, string | null> } {
  const dist = new Map<string, number>();
  const parent = new Map<string, string | null>();
  const queue: string[] = [];
  for (const s of sources) {
    if (blocked.has(s) || dist.has(s)) continue;
    dist.set(s, 0);
    parent.set(s, null);
    queue.push(s);
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(cur)!;
    for (const n of [...(g.adj.get(cur) ?? [])].sort()) {
      if (blocked.has(n) || dist.has(n)) continue;
      dist.set(n, d + 1);
      parent.set(n, cur);
      queue.push(n);
    }
  }
  return { dist, parent };
}

export interface PuzzleCheck {
  winnable: boolean;
  /** neighbours of the start word that cannot reach the target without the start word */
  strandedFirstMoves: string[];
  par: number | null;
  solution: string[] | null; // keys, start ... target
}

/**
 * The SPEC §6 invariant: every first move (neighbour of start) must reach the target in the
 * graph with the start word removed. Also computes par and one shortest solution.
 */
/**
 * How many different shortest solutions a puzzle has (capped at `cap`): paths of `par` links
 * from start to target that leave the start word behind after the first move (SPEC §6).
 */
export function countShortestRoutes(g: PairGraph, start: string, target: string, par: number, cap = 1000): number {
  const { dist } = bfs(g, [target], new Set([start]));
  const ways = new Map<string, number>([[target, 1]]);
  const byDist = [...dist.entries()].filter(([, d]) => d > 0 && d < par).sort((a, b) => a[1] - b[1]);
  for (const [n, d] of byDist) {
    let w = 0;
    for (const m of g.adj.get(n) ?? []) if (dist.get(m) === d - 1) w += ways.get(m) ?? 0;
    ways.set(n, Math.min(w, cap));
  }
  let total = 0;
  for (const n of g.adj.get(start) ?? []) if (dist.get(n) === par - 1) total += ways.get(n) ?? 0;
  return Math.min(total, cap);
}

export function checkPuzzle(g: PairGraph, start: string, target: string): PuzzleCheck {
  const firstMoves = [...(g.adj.get(start) ?? [])];
  if (!g.adj.has(target) || firstMoves.length === 0 || start === target) {
    return { winnable: false, strandedFirstMoves: firstMoves, par: null, solution: null };
  }
  const { dist, parent } = bfs(g, [target], new Set([start]));
  const stranded = firstMoves.filter((n) => !dist.has(n));
  let best: string | null = null;
  for (const n of firstMoves.sort()) {
    const d = dist.get(n);
    if (d === undefined) continue;
    if (best === null || d < dist.get(best)!) best = n;
  }
  if (best === null) return { winnable: false, strandedFirstMoves: stranded, par: null, solution: null };
  const solution = [start];
  let cur: string | null = best;
  while (cur !== null) {
    solution.push(cur);
    cur = parent.get(cur) ?? null;
  }
  return {
    winnable: stranded.length === 0,
    strandedFirstMoves: stranded,
    par: solution.length - 1,
    solution,
  };
}
