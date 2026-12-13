import { GameLoader } from "./Game";
import { ChainIcon, FlagIcon } from "./icons";
import { he } from "@/src/i18n/he";
import { missingPairUrl } from "@/src/lib/report";

export default function Home() {
  return (
    <main className="page">
      <header className="masthead">
        <div className="brand">
          <span className="brand-mark">
            <ChainIcon />
          </span>
          <h1>{he.title}</h1>
        </div>
        <p className="tagline">{he.tagline}</p>
      </header>
      <GameLoader />
      <details className="rules card">
        <summary>{he.howToPlay}</summary>
        <ul>
          {he.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
      <p className="report footer-report">
        <FlagIcon className="icon-sm" />
        <a href={missingPairUrl()} target="_blank" rel="noopener noreferrer">
          {he.reportFooter}
        </a>
      </p>
    </main>
  );
}
