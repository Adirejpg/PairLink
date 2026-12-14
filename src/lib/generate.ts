// Daily puzzle generation (SPEC §6, §8). Deterministic: same data + same dates = same puzzles.
import type { Puzzle } from "./data";
import { addDays, weekday } from "./dates";
import { type PairGraph, bfs, checkPuzzle, countShortestRoutes } from "./graph";
import { wordKey } from "./normalize";

export const MIN_START_DEGREE = 3;
/** A target must be part of this many phrases, so there are many ways to reach it. */
export const MIN_TARGET_DEGREE = 5;
/** Wanted number of different shortest solutions; relaxed to 2 for the same par, and to 1 only if nothing else fits. */
export const MIN_SHORTEST_ROUTES = 3;
export const RECENT_WINDOW_DAYS = 60;

/** Desired par by day of week (Israeli week starts on Sunday): harder toward the weekend. */
export function desiredPar(date: string): number {
  const d = weekday(date);
  if (d <= 2) return 3; // Sun-Tue
  if (d <= 4) return 4; // Wed, Thu
  return 5; // Fri, Sat
}

function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface StartInfo {
  /** Every first move can still reach the same part of the graph without the start word. */
  usable: boolean;
  /** Distance from the nearest first move to each word, with the start word blocked. */
  dist: Map<string, number>;
}

// One entry per start word, per graph. Building a year of puzzles reuses these instead of
// running a search for every start and target pair, which was far too slow on a big word list.
const startCache = new WeakMap<PairGraph, Map<string, StartInfo>>();

function startInfo(g: PairGraph, s: string): StartInfo {
  let cache = startCache.get(g);
  if (!cache) startCache.set(g, (cache = new Map()));
  const hit = cache.get(s);
  if (hit) return hit;
  const firstMoves = [...g.adj.get(s)!];
  const blocked = new Set([s]);
  // The puzzle is winnable for a target exactly when every first move sits in the target's part
  // of the graph once the start word is removed (SPEC §6). So all first moves must share one part.
  const reach = bfs(g, [firstMoves[0]], blocked).dist;
  const usable = firstMoves.every((n) => reach.has(n));
  const info: StartInfo = { usable, dist: usable ? bfs(g, firstMoves, blocked).dist : new Map() };
  cache.set(s, info);
  return info;
}

/** One puzzle for `date`, avoiding words in `recent`. Returns null if the graph has no fit. */
export function generatePuzzle(
  g: PairGraph,
  date: string,
  number: number,
  recent: Set<string>,
  core?: Set<string>,
): Puzzle | null {
  // Start and target words come from the everyday core list when one is given, so a puzzle never
  // asks for a technical term; any word may still appear along the way.
  const inCore = (k: string) => !core || core.has(k);
  const rand = seededRandom(`pairlink:${date}`);
  const want = desiredPar(date);
  const deg = (k: string) => g.adj.get(k)?.size ?? 0;
  const starts = shuffle(
    [...g.adj.keys()].filter((k) => deg(k) >= MIN_START_DEGREE && !recent.has(k) && inCore(k)).sort(),
    rand,
  );
  // Try the wanted par first, then easier and harder ones within 3..5. For each par, prefer
  // puzzles with several shortest solutions, so a player isn't hunting for the one route; a
  // single-route puzzle is the last resort.
  const pars = [want, want - 1, want + 1, want - 2, want + 2].filter((p) => p >= 3 && p <= 5);
  const tries = [
    ...pars.flatMap((par) => [MIN_SHORTEST_ROUTES, 2].map((minRoutes) => ({ par, minRoutes }))),
    ...pars.map((par) => ({ par, minRoutes: 1 })),
  ];
  for (const { par, minRoutes } of tries) {
    for (const s of starts) {
      const { usable, dist } = startInfo(g, s);
      if (!usable) continue;
      const targets = [...dist.entries()]
        .filter(([t, d]) => d + 1 === par && deg(t) >= MIN_TARGET_DEGREE && !recent.has(t) && inCore(t) && !g.adj.get(s)!.has(t))
        .map(([t]) => t)
        .sort();
      for (const t of shuffle(targets, rand)) {
        const check = checkPuzzle(g, s, t);
        if (check.winnable && check.par === par && check.solution && countShortestRoutes(g, s, t, par) >= minRoutes) {
          return {
            number,
            date,
            start: g.display.get(s)!,
            target: g.display.get(t)!,
            par,
            solution: check.solution.map((k) => g.display.get(k)!),
          };
        }
      }
    }
  }
  return null;
}

/**
 * Appends `days` puzzles after the last existing one (or from `firstDate` when there are none).
 * Existing puzzles are never changed: published puzzles are immutable.
 */
export function extendSchedule(
  g: PairGraph,
  existing: Puzzle[],
  days: number,
  firstDate: string,
  core?: Set<string>,
): Puzzle[] {
  const out = [...existing];
  for (let i = 0; i < days; i++) {
    const last = out[out.length - 1];
    const date = last ? addDays(last.date, 1) : firstDate;
    const number = last ? last.number + 1 : 1;
    // Avoid recently used words, relaxing the window when the graph is too small for it.
    let puzzle: Puzzle | null = null;
    for (const window of [RECENT_WINDOW_DAYS, 21, 7, 0]) {
      const recent = new Set<string>();
      for (const p of window > 0 ? out.slice(-window) : []) {
        recent.add(wordKey(p.start));
        recent.add(wordKey(p.target));
      }
      puzzle = generatePuzzle(g, date, number, recent, core);
      if (puzzle) break;
    }
    if (!puzzle) throw new Error(`No winnable puzzle found for ${date}`);
    out.push(puzzle);
  }
  return out;
}
