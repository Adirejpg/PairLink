import { GameLoader } from "./Game";
import { he } from "@/src/i18n/he";

export default function Home() {
  return (
    <main className="page">
      <header className="header">
        <h1>{he.title}</h1>
        <p className="tagline">{he.tagline}</p>
      </header>
      <GameLoader />
      <details className="rules">
        <summary>{he.howToPlay}</summary>
        <ul>
          {he.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
    </main>
  );
}
