"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { he } from "@/src/i18n/he";
import { type GameData, graphFromGameData } from "@/src/lib/client-data";
import type { Puzzle } from "@/src/lib/data";
import { type Link, nextWordHint, shortestRoute, validateMove } from "@/src/lib/game";
import { addDays, gameDate } from "@/src/lib/dates";
import type { PairGraph } from "@/src/lib/graph";
import { missingPairUrl } from "@/src/lib/report";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Loads the data file, picks today's puzzle (Asia/Jerusalem) and renders the game. */
export function GameLoader() {
  const [loaded, setLoaded] = useState<{ graph: PairGraph; puzzle: Puzzle | null; wiktionary: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${BASE_PATH}/data/game.json`)
      .then((r) => (r.ok ? (r.json() as Promise<GameData>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        const today = gameDate();
        setLoaded({
          graph: graphFromGameData(d),
          puzzle: d.puzzles.find((p) => p.date === today) ?? null,
          wiktionary: d.wiktionary,
        });
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="message">{he.errors.network}</p>;
  if (!loaded) return <section className="game" aria-busy="true" />;
  return (
    <>
      {loaded.puzzle ? <Game graph={loaded.graph} puzzle={loaded.puzzle} /> : <p className="message">{he.noPuzzle}</p>}
      {loaded.wiktionary && <footer className="credits">{he.credits}</footer>}
    </>
  );
}

interface Props {
  graph: PairGraph;
  puzzle: Puzzle;
}

// Everything stays in this browser (SPEC §9, Q12): no accounts, nothing sent about the player.
interface DayState {
  links: Link[];
  attempts: number;
  startedAt: number;
  solvedAt: number | null;
  hintLetter: string | null;
  hintUsed: boolean;
  /** The player has used show-the-way at least once (asked to confirm only the first time). */
  routeShown?: boolean;
  /** Words of the current shortest route revealed since the last move; one more per tap. */
  routeRevealed?: number;
  /** Every word revealed today, for the result. */
  routeWords?: number;
  par: number | null;
  solution: string[] | null;
}

interface Stats {
  solved: number;
  streak: number;
  maxStreak: number;
  lastSolved: string | null;
}

// Keyed by the puzzle as well as the date, so a corrected puzzle never loads an old chain.
const dayKey = (p: Puzzle) => `pairlink:day:${p.date}:${p.start}:${p.target}`;
const STATS_KEY = "pairlink:stats";

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Game({ graph, puzzle }: Props) {
  const { number, date, start, target } = puzzle;
  const [state, setState] = useState<DayState | null>(null);
  const [stats, setStats] = useState<Stats>({ solved: 0, streak: 0, maxStreak: 0, lastSolved: null });
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<string>("");
  // The last word rejected as unknown or unpaired, offered for a missing-pair report.
  const [rejected, setRejected] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirmRoute, setConfirmRoute] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load (or start) today's game.
  useEffect(() => {
    const saved = readJson<DayState>(dayKey(puzzle));
    setState(
      saved ?? {
        links: [],
        attempts: 0,
        startedAt: Date.now(),
        solvedAt: null,
        hintLetter: null,
        hintUsed: false,
        par: null,
        solution: null,
      },
    );
    setStats((s) => readJson<Stats>(STATS_KEY) ?? s);
  }, [puzzle]);

  useEffect(() => {
    if (state) localStorage.setItem(dayKey(puzzle), JSON.stringify(state));
  }, [state, puzzle]);

  // Clock, until solved.
  useEffect(() => {
    if (!state || state.solvedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state]);

  // Worked out again after every move, so it always starts from the chain as it is now.
  // Memoised so the clock ticking each second doesn't repeat the search.
  const chainText = state ? [start, ...state.links.map((l) => l.word)].join("|") : "";
  const wantRoute = Boolean(state && state.solvedAt === null);
  const route = useMemo(
    () => (wantRoute ? shortestRoute(graph, chainText.split("|"), target) : null),
    [wantRoute, graph, chainText, target],
  );

  if (!state) return <section className="game" aria-busy="true" />;

  const chain = [start, ...state.links.map((l) => l.word)];
  const solved = state.solvedAt !== null;
  const elapsed = (state.solvedAt ?? now) - state.startedAt;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const word = input.trim();
    if (!word || solved || !state) return;
    const result = validateMove(graph, chain, word, target);
    const attempts = state.attempts + 1;
    inputRef.current?.focus();
    if (!result.ok) {
      setState({ ...state, attempts });
      setMessage(he.errors[result.error]);
      setRejected(result.error === "unknown_word" || result.error === "no_pair" ? word : null);
      return;
    }
    // After a move the route is worked out afresh, so nothing of it is shown until the next tap.
    const next: DayState = { ...state, attempts, links: [...state.links, result.link], hintLetter: null, routeRevealed: 0 };
    if (result.solved) {
      next.solvedAt = Date.now();
      next.par = puzzle.par;
      next.solution = puzzle.solution;
      const yesterday = addDays(date, -1);
      const streak = stats.lastSolved === yesterday ? stats.streak + 1 : stats.lastSolved === date ? stats.streak : 1;
      const newStats: Stats = {
        solved: stats.lastSolved === date ? stats.solved : stats.solved + 1,
        streak,
        maxStreak: Math.max(stats.maxStreak, streak),
        lastSolved: date,
      };
      setStats(newStats);
      localStorage.setItem(STATS_KEY, JSON.stringify(newStats));
    }
    setState(next);
    setInput("");
    setRejected(null);
    setMessage(result.solved ? he.solvedTitle : "");
  }

  function askHint() {
    if (!state || state.hintUsed || solved) return;
    const word = nextWordHint(graph, chain, target);
    if (!word) {
      setMessage(he.hintNone);
      return;
    }
    setState({ ...state, hintUsed: true, hintLetter: word[0] });
  }

  /** Reveals one more word of the shortest route from the chain as it is now. */
  function revealNext() {
    if (!state || solved || !route) return;
    const revealed = state.routeRevealed ?? 0;
    setConfirmRoute(false);
    if (revealed >= route.length) return;
    setState({
      ...state,
      routeShown: true,
      routeRevealed: revealed + 1,
      routeWords: (state.routeWords ?? 0) + 1,
    });
  }

  async function share() {
    if (!state) return;
    const text = he.shareText(number, state.attempts, formatTime(elapsed), state.links.length, state.par ?? 0,
      state.hintUsed, state.routeWords ?? 0);
    try {
      await navigator.clipboard.writeText(text);
      setMessage(he.copied);
    } catch {
      setMessage(text);
    }
  }

  return (
    <section className="game">
      <p className="puzzle-number">{he.puzzleNumber(number)}</p>

      <div className="endpoints">
        <div className="endpoint">
          <span className="label">{he.startLabel}</span>
          <span className="word start">{start}</span>
        </div>
        <span className="arrow" aria-hidden="true">
          ←
        </span>
        <div className="endpoint">
          <span className="label">{he.targetLabel}</span>
          <span className="word target">{target}</span>
        </div>
      </div>

      <dl className="stats">
        <div>
          <dt>{he.attempts}</dt>
          <dd>{state.attempts}</dd>
        </div>
        <div>
          <dt>{he.time}</dt>
          <dd>{formatTime(elapsed)}</dd>
        </div>
        <div>
          <dt>{he.steps}</dt>
          <dd>{state.links.length}</dd>
        </div>
      </dl>

      <ol className="chain">
        <li className="link first">
          <span className="word start">{start}</span>
        </li>
        {state.links.map((l) => (
          <li key={l.word} className={`link${l.word === target ? " done" : ""}`}>
            <span className="word">{l.word}</span>
            <span className="via">
              {he.linkedVia} <strong>{l.phrase}</strong>
            </span>
          </li>
        ))}
      </ol>

      {!solved && (
        <form className="move" onSubmit={submit}>
          <label htmlFor="word" className="visually-hidden">
            {he.inputLabel}
          </label>
          <input
            id="word"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={he.inputPlaceholder}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            lang="he"
            dir="rtl"
            enterKeyHint="send"
            autoFocus
          />
          <button type="submit" disabled={!input.trim()}>
            {he.submit}
          </button>
        </form>
      )}

      <p className="message" role="status" aria-live="polite">
        {message}
      </p>

      {rejected && !solved && (
        <p className="report">
          <a href={missingPairUrl(rejected, chain)} target="_blank" rel="noopener noreferrer">
            {he.reportMissing}
          </a>
        </p>
      )}

      {!solved && (
        <div className="hint">
          {state.hintLetter ? (
            <p>{he.hintText(state.hintLetter)}</p>
          ) : (
            <button type="button" className="secondary" onClick={askHint} disabled={state.hintUsed}>
              {he.hintButton}
            </button>
          )}
        </div>
      )}

      {!solved && route && route.length > 0 && (
        <div className="route">
          {(state.routeRevealed ?? 0) > 0 && (
            <>
              <p className="route-title">{he.routeTitle(route.length)}</p>
              <ol className="route-steps">
                {route.slice(0, state.routeRevealed).map((l) => (
                  <li key={l.word}>
                    <span className="word">{l.word}</span>
                    <span className="via">
                      {he.linkedVia} <strong>{l.phrase}</strong>
                    </span>
                  </li>
                ))}
              </ol>
              {route.length > (state.routeRevealed ?? 0) && (
                <p className="route-remaining">{he.routeRemaining(route.length - (state.routeRevealed ?? 0))}</p>
              )}
            </>
          )}
          {confirmRoute ? (
            <div className="route-confirm">
              <p>{he.routeConfirm}</p>
              <button type="button" onClick={revealNext}>
                {he.routeYes}
              </button>
              <button type="button" className="secondary" onClick={() => setConfirmRoute(false)}>
                {he.routeNo}
              </button>
            </div>
          ) : (
            (state.routeRevealed ?? 0) < route.length && (
              <button
                type="button"
                className="secondary"
                onClick={() => (state.routeShown ? revealNext() : setConfirmRoute(true))}
              >
                {state.routeShown ? he.routeNext : he.routeButton}
              </button>
            )
          )}
        </div>
      )}

      {solved && (
        <div className="result">
          <p>{he.solvedText(state.links.length, state.par ?? state.links.length)}</p>
          {state.solution && (
            <p className="solution">
              {he.shortestPath}: {state.solution.join(" · ")}
            </p>
          )}
          <button type="button" onClick={share}>
            {he.share}
          </button>
          <p className="streak">
            {he.played}: {stats.solved} · {he.streak}: {stats.streak}
          </p>
        </div>
      )}
    </section>
  );
}
