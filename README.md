# PairLink (שרשרת)

A nice daily game: a Hebrew word-chain puzzle for the web.

Every day everyone gets the same start word and target word. You build a chain where each new word forms a known Hebrew compound phrase with a word already in the chain. Reach the target and you've solved the day's puzzle. The score is how many attempts and how much time it took.

## How to play

| Move | You type | Links to | Phrase |
|---|---|---|---|
| Start | | | `כוס` |
| 1 | `קפה` | `כוס` | `כוס קפה` |
| 2 | `בית` | `קפה` | `בית קפה` |
| 3 | `חולים` | `בית` | `בית חולים` ✅ |

- Your first word must pair with the start word.
- After that, any word in your chain **except the start word** can be extended.
- Word order in a phrase doesn't matter, and each word can appear only once.
- Every puzzle is guaranteed to be winnable, whatever valid moves you make.

Full rules: [SPEC.md](SPEC.md).

## Running it

Needs Node 22+ and pnpm.

```bash
pnpm install
pnpm dev                # http://localhost:3000 (builds public/data/game.json first)
pnpm test               # unit tests
pnpm typecheck
pnpm data:validate      # data checks, incl. winnability of every upcoming puzzle
pnpm build              # static site in out/
```

## Deploying

The game is a static site on GitHub Pages: https://adirejpg.github.io/PairLink/

Every push to `main` runs typecheck, tests, data validation and the build, then deploys (`.github/workflows/pages.yml`). Pages must be set to deploy from **GitHub Actions** in the repo's Settings → Pages. The puzzle changes at midnight Asia/Jerusalem.

## Data

| File | What it holds |
|---|---|
| `data/pairs.csv` | Compound pairs (`id,first,second,phrase,status,source`). |
| `data/aliases.csv` | Extra accepted spellings. Construct forms are derived from the phrases automatically. |
| `data/puzzles.json` | The daily schedule, from #1 on 2026-12-13. |

### Importing Hebrew Wiktionary

v1 ships with about 400 hand-picked pairs (`source=claude-seed`). To grow the database from Hebrew Wiktionary:

```bash
curl -LO https://dumps.wikimedia.org/hewiktionary/latest/hewiktionary-latest-pages-articles.xml.bz2
bzcat hewiktionary-latest-pages-articles.xml.bz2 | pnpm data:import-wiktionary --dry-run   # look first
bzcat hewiktionary-latest-pages-articles.xml.bz2 | pnpm data:import-wiktionary
pnpm data:validate
pnpm puzzles:generate 365 --regenerate-future   # rebuild puzzles after today with the bigger graph
```

Wiktionary content is CC BY-SA 4.0; the site shows the attribution automatically once imported pairs are present.

### More puzzles

```bash
pnpm puzzles:generate 90    # append 90 more days; existing puzzles never change
```

## Layout

```
app/               Next.js page and the game component (moves are checked in the browser)
src/i18n/he.ts     every player-facing string (Hebrew only)
src/lib/           normalization, pair graph, move validation, puzzle generator, data loading
scripts/           validate-data, generate-puzzles, import-wiktionary, build-client-data
data/              pairs, aliases, puzzle schedule
tests/             Vitest unit tests
```

## Docs

- [SPEC.md](SPEC.md): rules, Hebrew text handling, the winnability guarantee, data format.
- [CLAUDE.md](CLAUDE.md): working rules for coding agents and humans.

## Licence

Code: not licensed yet (all rights reserved). Pair data imported from Hebrew Wiktionary is CC BY-SA 4.0.
