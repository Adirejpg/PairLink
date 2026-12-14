# CLAUDE.md — working rules for PairLink

Read this before changing anything. [SPEC.md](SPEC.md) is the source of truth for game behaviour; if code and SPEC disagree, raise it instead of silently picking one.

## Project in one paragraph

PairLink (players see the Hebrew title שרשרת) is a daily Hebrew word-chain web game. Players grow a chain from a start word to a target word; each new word must form a known Hebrew compound pair with a chain word other than the start word. Non-negotiable: the game is **entirely in Hebrew**, **every daily puzzle is always winnable**, the **compound-pair database** is the core asset, and **no per-user or private data is collected**.

## Stack

Next.js (App Router) + TypeScript, exported as a static site to GitHub Pages (`https://adirejpg.github.io/PairLink/`), pnpm, Vitest. No server and no database: data lives in `data/`; the build turns it into `public/data/game.json`, and moves are checked in the browser with the same `src/lib` code the scripts use. Keep the site static: no API routes, no server-only features.

## Commands

```bash
pnpm install
pnpm dev                     # local dev server
pnpm test                    # unit tests
pnpm typecheck
pnpm build                   # static site in out/ (set PAGES_BASE_PATH=/PairLink to match Pages)
pnpm data:validate           # schema, duplicates, aliases, winnability + par of upcoming puzzles
pnpm puzzles:generate [days] # append puzzles; --regenerate-future rebuilds only dates after today
bzcat <dump>.xml.bz2 | pnpm data:import-wiktionary [--dry-run]
```

Run `pnpm typecheck && pnpm test && pnpm data:validate` before every commit.

## Hard rules

1. **Winnability is a release gate.** Any change to pair data, normalization, validation or the generator must keep every puzzle from today on winnable under the SPEC §6 invariant, with its stored par. `pnpm data:validate` must pass. Never weaken or skip that check to get a green build.
2. **One source of truth for validity.** Move validation (`src/lib/game.ts`) and generation (`src/lib/generate.ts`) share `src/lib/graph.ts` and `src/lib/normalize.ts`. Never duplicate that logic.
3. **Published puzzles are immutable.** Never edit today's or a past entry in `data/puzzles.json`. Only dates after today may be regenerated (`--regenerate-future`). Don't remove an approved pair that a puzzle from today on depends on; the validator will catch it.
4. **Data provenance.** Every pair has a `source`. Pairs from a curated dictionary (Hebrew Wiktionary) may be imported as `approved` by the import script's rule; pairs mined from other text or suggested by a model go in as `candidate` until a human approves them. Never import data without recording its source and licence. Wiktionary data is CC BY-SA 4.0 and keeps the on-site attribution.
5. **Hebrew only for players.** No English in player-facing text, including errors and share text. All strings live in `src/i18n/he.ts`; no hard-coded Hebrew in components.
6. **Privacy.** No accounts, cookies for tracking, analytics, or per-user data on the server. Player state stays in the browser's `localStorage`. Adding any analytics needs the owner's explicit go-ahead and must be aggregate only.
7. **Deploys come from `main`.** A push to `main` deploys to GitHub Pages once the checks pass, so `main` must always be green. The schedule and solutions ship to the browser; that is accepted (SPEC §8), but the UI shows the solution only after the puzzle is solved.
8. **No secrets in the repo or the site.** Everything in `public/` and the build is public.

## Conventions

### Language

- Code, identifiers, comments, commit messages, PRs and docs: English.
- Hebrew appears in data files, `src/i18n/he.ts`, test fixtures and examples. In Markdown, put Hebrew in backticks or table cells.

### Hebrew text

- All comparison goes through `wordKey()` in `src/lib/normalize.ts` (strips niqqud, folds final letters, maps `'`/`"` to `׳`/`״`).
- Never strip prefix letters automatically. Add an alias in `data/aliases.csv` instead.
- Canonical spelling is full spelling (כתיב מלא). Store pairs indefinite where usage allows.

### Data files

- `data/pairs.csv`: UTF-8 without BOM, sorted by `id`, no commas or ASCII double quotes in fields. Ids are stable and never reused, even after rejection.
- A pair is the same pair in either order; the validator rejects duplicates.

### Time

- The game day is the calendar day in Asia/Jerusalem (`src/lib/dates.ts`), computed in the browser with that time zone, never with the device's own zone.

### RTL and UI

- `<html lang="he" dir="rtl">`. CSS logical properties only (`margin-inline-start`, `padding-block`, `text-align: start`); no `left`/`right`.
- Look and feel: colours, radii and shadows are CSS variables at the top of `app/globals.css` (light and dark). The font is Rubik, bundled from `@fontsource-variable/rubik`. Icons are inline SVG in `app/icons.tsx`. Every animation is switched off under `prefers-reduced-motion`.
- App icon: `python3 scripts/make-icons.py` (Pillow) draws the home-screen icons and favicons into public/. The web manifest is app/manifest.ts; public paths in it and in layout metadata need the base path prefix.
- Missing-pair reports: `.github/workflows/missing-pairs.yml` reads the open issues labelled `missing-pair` (filed from the link in the game) and keeps one pull request, branch `reported-pairs`, that adds their pairs with source `player-report`. Parsing is in `src/lib/reports.ts` (tested); report text is untrusted, so it is only read through the API into a file, never put into a shell command. The pull request is rebuilt from main nightly; puzzles after today are rebuilt only when the new pairs break their par.
- Mobile first; test with the native Hebrew keyboard.
- Labelled inputs, visible focus, feedback through the ARIA live region.
- No third-party requests (fonts, scripts) without a reason in the PR.

### Testing

- Unit tests cover normalization, move validation (start-word rule, repeats, either-order pairs, aliases), the winnability invariant, hints, the show-the-way route and the generator. The SPEC §4.1 example is a test case.
- Bug fixes come with a failing test first.

### Git

- Small, focused changes. Branches: `feat/…`, `fix/…`, `data/…`, `docs/…`, `chore/…`. Conventional Commits.
- Data-only changes go in their own `data:` commits, separate from code.
- Don't rewrite history on shared branches or force-push `main`.
- Explain any new dependency in the PR; prefer small local utilities.

### Changing the rules

A change to game rules, scoring or the winnability invariant starts as a SPEC.md change the owner approves, then code.

## When unsure

Ask the owner before anything that affects players: rules, scoring, which pairs are valid, the puzzle schedule, time zone, privacy or data licensing. Reversible code choices inside the agreed design are yours to make; note them in the commit or PR.
