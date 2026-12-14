"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { he } from "@/src/i18n/he";
import { type GameData, graphFromGameData } from "@/src/lib/client-data";
import type { Puzzle } from "@/src/lib/data";
import { type Link, missInfo, nextWordHint, shortestRoute, shortestRoutes, validateMove } from "@/src/lib/game";
import { addDays, gameDate } from "@/src/lib/dates";
import { countShortestRoutes, type PairGraph } from "@/src/lib/graph";
import { wordKey } from "@/src/lib/normalize";
import { missingPairUrl } from "@/src/lib/report";
import { ArrowIcon, BulbIcon, ChainIcon, CompassIcon, FlagIcon, ShareIcon } from "./icons";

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

  if (failed) return <p className="message message-error visible">{he.errors.network}</p>;
  if (!loaded) return <section className="game loading" aria-busy="true"><div className="board card skeleton" /></section>;
  return (
    <>
      {loaded.puzzle ? <Game graph={loaded.graph} puzzle={loaded.puzzle} /> : <p className="message visible">{he.noPuzzle}</p>}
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
  const [messageKind, setMessageKind] = useState<"info" | "error" | "success">("info");
  // The last word rejected as unknown or unpaired, offered for a missing-pair report.
  const [rejected, setRejected] = useState<string | null>(null);
  // Known words one letter away from a rejected unknown word, offered as a tap.
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [confirmRoute, setConfirmRoute] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  /** Shows a status line; errors also give the input a short shake. */
  function say(text: string, kind: "info" | "error" | "success" = "info") {
    setMessage(text);
    setMessageKind(kind);
    if (kind === "error" && formRef.current) {
      const f = formRef.current;
      f.classList.remove("shake");
      void f.offsetWidth; // restart the animation
      f.classList.add("shake");
    }
  }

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

  // After a solve: every shortest route (up to 50), the player's own first when it is one of them.
  const isSolved = Boolean(state && state.solvedAt !== null);
  const routes = useMemo(() => {
    if (!isSolved) return null;
    const all = shortestRoutes(graph, start, target, 50);
    if (all.length === 0) return null;
    const played = chainText.split("|").map(wordKey);
    const at = all.findIndex((r) => r.length === played.length && r.every((w, i) => wordKey(w) === played[i]));
    const list = at > 0 ? [all[at], ...all.filter((_, i) => i !== at)] : all;
    const count = all.length < 50 ? all.length : countShortestRoutes(graph, wordKey(start), wordKey(target), all[0].length - 1);
    return { list, count, mine: at >= 0 ? 0 : -1 };
  }, [isSolved, graph, start, target, chainText]);

  if (!state) return <section className="game loading" aria-busy="true"><div className="board card skeleton" /></section>;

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
      const miss = missInfo(graph, chain, word, result.error);
      say(
        miss.kind === "gap" ? he.gap(miss.between) : miss.kind === "did_you_mean" ? he.unknownTypo : he.errors[result.error],
        "error",
      );
      setSuggestions(miss.kind === "did_you_mean" ? miss.words : []);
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
    setSuggestions([]);
    say(""); // a solve is celebrated by the result card
  }

  function askHint() {
    if (!state || state.hintUsed || solved) return;
    const word = nextWordHint(graph, chain, target);
    if (!word) {
      say(he.hintNone);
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
      say(he.copied, "success");
    } catch {
      say(text);
    }
  }

  const revealed = state.routeRevealed ?? 0;
  const parSteps = puzzle.par;

  return (
    <section className="game">
      <div className="board card">
        <div className="board-top">
          <span className="badge">{he.puzzleNumber(number)}</span>
          {parSteps ? <span className="par">{he.parLabel(parSteps)}</span> : null}
        </div>

        <div className="endpoints">
          <div className="tile tile-start">
            <span className="tile-label">{he.startLabel}</span>
            <span className="tile-word">{start}</span>
          </div>
          <div className="bridge" aria-hidden="true">
            <span className="bridge-line" />
            <ChainIcon className="bridge-icon" />
            <span className="bridge-line" />
          </div>
          <div className={`tile tile-target${solved ? " reached" : ""}`}>
            <span className="tile-label">{he.targetLabel}</span>
            <span className="tile-word">{target}</span>
          </div>
        </div>

        <dl className="stats">
          <div className="stat">
            <dt>{he.attempts}</dt>
            <dd>{state.attempts}</dd>
          </div>
          <div className="stat">
            <dt>{he.time}</dt>
            <dd>{formatTime(elapsed)}</dd>
          </div>
          <div className="stat">
            <dt>{he.steps}</dt>
            <dd>{state.links.length}</dd>
          </div>
        </dl>
      </div>

      <ol className="chain" aria-label={he.chainLabel}>
        <li className="node node-start">
          <span className="bead">{start}</span>
        </li>
        {state.links.map((l, i) => (
          <li key={l.word} className={`node${l.word === target ? " node-target" : ""}`} style={{ ["--i" as string]: i }}>
            <span className="connector">
              <span className="phrase">{l.phrase}</span>
            </span>
            <span className="bead">{l.word}</span>
          </li>
        ))}
        {!solved && (
          <li className="node node-next" aria-hidden="true">
            <span className="connector" />
            <span className="bead bead-ghost">?</span>
          </li>
        )}
      </ol>

      {!solved && (
        <form ref={formRef} className="move" onSubmit={submit} onAnimationEnd={() => formRef.current?.classList.remove("shake")}>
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
          <button type="submit" className="submit" disabled={!input.trim()} aria-label={he.submit}>
            <span className="submit-text">{he.submit}</span>
            <ArrowIcon className="icon" />
          </button>
        </form>
      )}

      <p className={`message message-${messageKind}${message ? " visible" : ""}`} role="status" aria-live="polite">
        {message}
      </p>

      {suggestions.length > 0 && !solved && (
        <p className="suggest">
          {he.didYouMean}
          {suggestions.map((w) => (
            <button
              key={w}
              type="button"
              className="suggest-word"
              onClick={() => {
                setInput(w);
                setSuggestions([]);
                inputRef.current?.focus();
              }}
            >
              {w}
            </button>
          ))}
        </p>
      )}

      {rejected && !solved && (
        <p className="report">
          <FlagIcon className="icon-sm" />
          <a href={missingPairUrl(rejected, chain)} target="_blank" rel="noopener noreferrer">
            {he.reportMissing}
          </a>
        </p>
      )}

      {!solved && (
        <div className="helpers">
          {state.hintLetter ? (
            <p className="hint-letter">
              <BulbIcon className="icon-sm" />
              {he.hintText(state.hintLetter)}
            </p>
          ) : (
            <button type="button" className="ghost" onClick={askHint} disabled={state.hintUsed}>
              <BulbIcon className="icon-sm" />
              {he.hintButton}
            </button>
          )}
          {route && route.length > revealed && !confirmRoute && (
            <button
              type="button"
              className="ghost"
              onClick={() => (state.routeShown ? revealNext() : setConfirmRoute(true))}
            >
              <CompassIcon className="icon-sm" />
              {state.routeShown ? he.routeNext : he.routeButton}
            </button>
          )}
        </div>
      )}

      {!solved && confirmRoute && (
        <div className="route-confirm card">
          <p>{he.routeConfirm}</p>
          <div className="row">
            <button type="button" onClick={revealNext}>
              {he.routeYes}
            </button>
            <button type="button" className="ghost" onClick={() => setConfirmRoute(false)}>
              {he.routeNo}
            </button>
          </div>
        </div>
      )}

      {!solved && route && revealed > 0 && (
        <div className="route card">
          <p className="route-title">
            <CompassIcon className="icon-sm" />
            {he.routeTitle(route.length)}
          </p>
          <ol className="route-steps">
            {route.slice(0, revealed).map((l) => (
              <li key={l.word}>
                <span className="bead bead-small">{l.word}</span>
                <span className="phrase">{l.phrase}</span>
              </li>
            ))}
          </ol>
          {route.length > revealed && <p className="route-remaining">{he.routeRemaining(route.length - revealed)}</p>}
        </div>
      )}

      {solved && (
        <div className="result card">
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} style={{ ["--i" as string]: i }} />
            ))}
          </div>
          <p className="result-title">{he.solvedTitle}</p>
          <p className="result-text">{he.solvedText(state.links.length, state.par ?? state.links.length)}</p>
          <dl className="result-stats">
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
              <dd>
                {state.links.length}
                <small> / {state.par ?? state.links.length}</small>
              </dd>
            </div>
          </dl>
          {routes && routes.list.length > 0 && (
            <div className="solution">
              <p className="solution-label">{he.routesSummary(routes.count, state.par ?? routes.list[0].length - 1, routes.mine >= 0)}</p>
              {routes.list.slice(0, 3).map((r, i) => (
                <div key={r.join("|")} className={`solution-route${i === routes.mine ? " mine" : ""}`}>
                  {i === routes.mine && <p className="solution-tag">{he.yourRoute}</p>}
                  <ol className="solution-path" aria-label={i === routes.mine ? he.yourRoute : undefined}>
                    {r.map((w) => (
                      <li key={w} className="bead bead-small">
                        {w}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              {routes.count > 3 && <p className="solution-more">{he.moreRoutes(routes.count - 3)}</p>}
            </div>
          )}
          <button type="button" className="share" onClick={share}>
            <ShareIcon className="icon" />
            {he.share}
          </button>
          <p className="streak">
            <span>
              {he.played}: <strong>{stats.solved}</strong>
            </span>
            <span>
              {he.streak}: <strong>{stats.streak}</strong>
            </span>
          </p>
        </div>
      )}
    </section>
  );
}
