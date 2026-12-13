"use client";

import { useEffect, useRef, useState } from "react";
import { he } from "@/src/i18n/he";
import type { Link, MoveError } from "@/src/lib/game";
import { addDays } from "@/src/lib/dates";

interface Props {
  number: number;
  date: string;
  start: string;
  target: string;
}

// Everything stays in this browser (SPEC §9, Q12): no accounts, nothing sent about the player.
interface DayState {
  links: Link[];
  attempts: number;
  startedAt: number;
  solvedAt: number | null;
  hintLetter: string | null;
  hintUsed: boolean;
  par: number | null;
  solution: string[] | null;
}

interface Stats {
  solved: number;
  streak: number;
  maxStreak: number;
  lastSolved: string | null;
}

const dayKey = (date: string) => `pairlink:day:${date}`;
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

export function Game({ number, date, start, target }: Props) {
  const [state, setState] = useState<DayState | null>(null);
  const [stats, setStats] = useState<Stats>({ solved: 0, streak: 0, maxStreak: 0, lastSolved: null });
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  // Load (or start) today's game.
  useEffect(() => {
    const saved = readJson<DayState>(dayKey(date));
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
  }, [date]);

  useEffect(() => {
    if (state) localStorage.setItem(dayKey(date), JSON.stringify(state));
  }, [state, date]);

  // Clock, until solved.
  useEffect(() => {
    if (!state || state.solvedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state]);

  if (!state) return <section className="game" aria-busy="true" />;

  const chain = [start, ...state.links.map((l) => l.word)];
  const solved = state.solvedAt !== null;
  const elapsed = (state.solvedAt ?? now) - state.startedAt;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const word = input.trim();
    if (!word || busy || solved || !state) return;
    setBusy(true);
    try {
      const res = await fetch("/api/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, chain, word }),
      });
      const data = (await res.json()) as
        | { ok: true; link: Link; solved: boolean; par?: number; solution?: string[] }
        | { ok: false; error: MoveError };
      const attempts = state.attempts + 1;
      if (!data.ok) {
        setState({ ...state, attempts });
        setMessage(he.errors[data.error]);
        return;
      }
      const next: DayState = { ...state, attempts, links: [...state.links, data.link], hintLetter: null };
      if (data.solved) {
        next.solvedAt = Date.now();
        next.par = data.par ?? null;
        next.solution = data.solution ?? null;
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
      setMessage(data.solved ? he.solvedTitle : "");
    } catch {
      setMessage(he.errors.network);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function askHint() {
    if (!state || state.hintUsed || solved) return;
    try {
      const res = await fetch("/api/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, chain }),
      });
      const data = (await res.json()) as { letter: string | null };
      if (!data.letter) {
        setMessage(he.hintNone);
        return;
      }
      setState({ ...state, hintUsed: true, hintLetter: data.letter });
    } catch {
      setMessage(he.errors.network);
    }
  }

  async function share() {
    if (!state) return;
    const text = he.shareText(number, state.attempts, formatTime(elapsed), state.links.length, state.par ?? 0, state.hintUsed);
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
            disabled={busy}
            autoFocus
          />
          <button type="submit" disabled={busy || !input.trim()}>
            {he.submit}
          </button>
        </form>
      )}

      <p className="message" role="status" aria-live="polite">
        {message}
      </p>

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
