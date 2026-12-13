import { GameLoader } from "./Game";
import { he } from "@/src/i18n/he";
import { missingPairUrl } from "@/src/lib/report";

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
      <p className="report footer-report">
        <a href={missingPairUrl()} target="_blank" rel="noopener noreferrer">
          {he.reportFooter}
        </a>
      </p>
    </main>
  );
}
