import { Game } from "./Game";
import { he } from "@/src/i18n/he";
import { gameDate } from "@/src/lib/dates";
import { puzzleForDate, usesWiktionaryData } from "@/src/lib/load";

// The puzzle changes at midnight Asia/Jerusalem, so never serve a cached page.
export const dynamic = "force-dynamic";

export default function Home() {
  const date = gameDate();
  const puzzle = puzzleForDate(date);
  return (
    <main className="page">
      <header className="header">
        <h1>{he.title}</h1>
        <p className="tagline">{he.tagline}</p>
      </header>
      {puzzle ? (
        <Game number={puzzle.number} date={puzzle.date} start={puzzle.start} target={puzzle.target} />
      ) : (
        <p className="message">{he.noPuzzle}</p>
      )}
      <details className="rules">
        <summary>{he.howToPlay}</summary>
        <ul>
          {he.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
      {usesWiktionaryData() && <footer className="credits">{he.credits}</footer>}
    </main>
  );
}
