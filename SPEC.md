# PairLink (שרשרת) — Game Specification

Status: **v1.0** (2026-12-13). The owner answered every design question on 2026-12-13; those answers are folded into the sections below. The repository is called **PairLink**; players see the Hebrew title **שרשרת**, since the game itself is Hebrew only.

---

## 1. Summary

A daily word-chain web game, entirely in Hebrew. Each day every player gets the same puzzle: a **start word** and a **target word**. The player grows a chain of words where every new word must form a known Hebrew **compound pair** (צירוף מילים) with a word already in the chain. The puzzle is solved when the target word joins the chain.

## 2. Product principles

1. **Entirely in Hebrew.** All player-facing text, words, messages and share text are Hebrew. The UI is right-to-left.
2. **Every daily puzzle is always winnable.** No sequence of valid moves can leave the player unable to reach the target (§6).
3. **A large database of compound pairs** is the core asset. Its quality and coverage decide whether the game feels fair.
4. **Any word already in the chain, except the start word, can be used to continue the chain.**
5. **Privacy:** no accounts, and no per-user or private data is collected unless the owner decides otherwise.

## 3. Core concepts

| Term | Meaning |
|---|---|
| Word | A single Hebrew token in its base form, e.g. `בית`. |
| Compound pair | Two words that together form an established Hebrew phrase, e.g. `בית` + `ספר` → `בית ספר`. |
| Display phrase | How the pair is written, including construct forms: `ארוחה` + `בוקר` → `ארוחת בוקר`. |
| Chain | The words the player has placed, with the link that admitted each one. Structurally a tree rooted at the start word. |
| Link (step) | One accepted move: a new word plus the chain word it pairs with. |
| Attempt | Any word the player submits, accepted or rejected. |
| Par | Length of the shortest possible solution, in links. |

## 4. Rules of play

1. The puzzle shows the start word and the target word.
2. **First move:** the player enters a word that pairs with the **start word**.
3. **Later moves:** the player enters a word that pairs with **any chain word except the start word**. The start word is used for the first link only.
4. A word may appear in the chain only once.
5. The puzzle is solved when the target word is accepted.
6. **Pair order does not matter.** From `קפה` the player may add `בית` because `בית קפה` is a known pair. The UI always shows the phrase in its correct order.
7. Invalid input is rejected with a short Hebrew message, counts as an attempt and does not change the chain.

### 4.1 Example puzzle

Start `כוס`, target `חולים`. Par = 3.

| Move | New word | Pairs with | Phrase shown |
|---|---|---|---|
| 1 | `קפה` | `כוס` (start) | `כוס קפה` |
| 2 | `בית` | `קפה` | `בית קפה` |
| 3 | `חולים` | `בית` | `בית חולים` ✅ |

After move 1, adding `מים` is rejected: it only pairs with the start word (`כוס מים`).

### 4.2 Player messages

| Situation | Message |
|---|---|
| Not a single Hebrew word | `יש להקליד מילה אחת בעברית` |
| Unknown word | `המילה הזו עוד לא במאגר שלנו`; when a known word is one letter away, `המילה הזו לא במאגר שלנו. אולי שגיאת הקלדה?` with up to two such words to tap (ones that link to the chain first) |
| Word already in chain | `המילה כבר בשרשרת` |
| Pairs only with the start word (after move 1) | `אי אפשר להמשיך ממילת הפתיחה` |
| No pair with any eligible word | `המילה במאגר, אבל אין לה צירוף עם אף מילה בשרשרת`; when it can be reached, how many words are missing between it and the chain (1–3), or that it is still far from the chain |

Unknown and unpaired words also offer the missing-pair report link.
All strings live in `src/i18n/he.ts`.

## 5. Hebrew text handling

Input is compared through `src/lib/normalize.ts`:

1. NFC, trimmed. A move is one word: input with spaces, maqaf (`־`) or a hyphen is rejected.
2. Niqqud and cantillation marks are stripped.
3. Final letters compare equal to regular letters (`ך ם ן ף ץ` ↔ `כ מ נ פ צ`).
4. ASCII `'` and `"` become geresh `׳` and gershayim `״`.
5. **No automatic prefix stripping** (ה, ו, ב, כ, ל, מ, ש): too many base words start with these letters.
6. **Aliases:** when a display phrase spells a word differently from its base form (construct `ארוחת` for `ארוחה`, article `הארץ` for `ארץ`), the player may type either. These aliases are derived from the phrases automatically; extra ones (spelling variants) go in `data/aliases.csv`. A real word always wins over an alias with the same spelling.
7. Canonical spelling is full spelling (כתיב מלא).

## 6. "Always winnable" guarantee

Because the start word is used for the first link only, a careless first move could strand the player if the generator only checked that *some* path exists. The generator and the data validator enforce:

> Let **G** be the undirected pair graph and **G′** = G without the start word. For **every** neighbour *n* of the start word, the target is reachable from *n* in G′.

The chain only grows and any non-start chain word may be extended, so the target stays reachable from every state the player can reach.

Generator constraints:

- The target is not a direct neighbour of the start word.
- Par is 3–5: 3 Sunday to Tuesday, 4 on Wednesday and Thursday, 5 on Friday and Saturday (harder toward the weekend). If no puzzle fits the wanted par, the nearest par in 3–5 is used.
- The target word is part of at least 5 approved pairs, so many routes lead to it.
- A puzzle should have at least 3 different shortest solutions, or 2 if none fits that par; a puzzle with a single shortest solution is used only when nothing else fits. Difficulty comes from the number of steps, not from hunting for one hidden route.
- The start word has at least 3 pairs; the target at least 2.
- Start and target words are not reused within 60 days where the data allows; the window shrinks (21, 7, 0 days) only when it has to.
- Play-time validation uses exactly the same approved pairs as the generator.

`pnpm data:validate` re-checks the invariant and par for every puzzle from today on, and CI runs it on every change.

A consequence worth knowing: any start word with a "dead-end" partner (a word with no other pair) can never be a start word. With the small v1 seed list this leaves few start words; a larger database fixes it.

## 7. Compound-pair database

### 7.1 What counts as a pair

- Exactly two words, both single tokens.
- An established phrase a typical adult Hebrew speaker recognizes: construct-state nouns (`בית ספר`, `תחנת רכבת`) and fixed noun + adjective phrases (`יד שנייה`, `רכבת קלה`).
- Stored indefinite where usage allows (`ראש ממשלה`); fixed names keep their article in the display phrase (`כדור הארץ`, base words `כדור` + `ארץ`).
- No proper names, no slang, nothing offensive.

### 7.2 Files

`data/pairs.csv` — UTF-8, no BOM, sorted by `id`, no commas or ASCII quotes inside fields:

| Column | Example | Notes |
|---|---|---|
| `id` | `p_00123` | Stable, never reused. |
| `first` | `ארוחה` | Base form. |
| `second` | `בוקר` | Base form. |
| `phrase` | `ארוחת בוקר` | Display form, two words. |
| `status` | `approved` | `candidate` / `approved` / `rejected`. Only `approved` is playable. |
| `source` | `hewiktionary` | Where the pair came from. |

`data/aliases.csv` — `alias,base,note` for extra accepted spellings.

`data/puzzles.json` — the schedule: `number`, `date`, `start`, `target`, `par`, `solution`.

### 7.3 Sources

- **Hebrew Wiktionary** (ויקימילון) is the main source: a credible, human-edited dictionary. `pnpm data:import-wiktionary` reads a dump and adds its two-word entries. Entries whose page calls them a צירוף are imported as `approved`; other two-word entries come in as `candidate`. Wiktionary content is **CC BY-SA 4.0**: every imported pair has `source=hewiktionary`, and the site shows an attribution line automatically once such pairs are present. Derived data stays under CC BY-SA.
- **`claude-seed`:** about 400 common pairs written by Claude for v1, so the game works before the first import. The owner can skim or replace them at any time.
- Pairs mined from other text or suggested by a model enter as `candidate` and need a human to approve them.

### 7.4 Validation (`pnpm data:validate`)

Schema, ids, sorting, single Hebrew words, two-word phrases, duplicates in either order, alias conflicts, and the §6 invariant plus par for every puzzle from today on. Past puzzles that drift only produce warnings.

## 8. Daily puzzle

- One puzzle per calendar day in **Asia/Jerusalem**, the same for everyone, numbered from #1 on 2026-12-13.
- Puzzles are generated ahead (`pnpm puzzles:generate`) into `data/puzzles.json` with a reference solution.
- **Published puzzles are immutable.** `--regenerate-future` rebuilds only puzzles after today, e.g. after a large data import.
- The browser picks "today" as the calendar day in Asia/Jerusalem. The whole schedule, including future puzzles and solutions, ships with the site and sits in the public repository; at the current scale (a few dozen players, nobody cheating on purpose) the owner accepted that.

## 9. Scoring and sharing

- **No fail state.** The player can keep going until solved.
- **Score = attempts and time.** Attempts count every submitted word, valid or not. Time runs from first opening the day's puzzle until it is solved. Steps and par are shown alongside.
- **One optional hint** per puzzle: the first letter of the next word on a shortest route from the current chain. Using it is shown in the result.
- **Show the way** ("תקועים? הראו לי את הדרך"), for a player who has wandered off: each tap reveals the next word of a shortest way to finish from the chain as it is now, with the pair it makes and how many words are left (the first tap asks for confirmation). It follows the move rules (no going back through the start word, no repeats). After every move the route is worked out again and nothing of it is shown until the next tap. The player still types the words in, and the result says how many words were revealed.
- After solving, the player sees how many shortest routes there are and up to three of them. When the player's own chain is one of them it is shown first and marked ("מצאת אחת מ־4 הדרכים הקצרות ביותר").
- Share text (copied to the clipboard), e.g.:

  ```
  שרשרת #12
  9 ניסיונות · 2:41 · 5 צעדים (שיא: 3)
  ללא רמז
  ```

- Stats (puzzles solved, current streak) are kept only in the browser's `localStorage`.

## 10. Architecture

- Next.js (App Router) + TypeScript, exported as a **static site** and hosted on **GitHub Pages** at `https://adirejpg.github.io/PairLink/`. pnpm. Vitest for tests.
- GitHub Pages has no server, so moves and hints are checked in the browser. The build turns the data files into `public/data/game.json` (approved pairs, aliases, schedule), which the page loads once. The data stays as plain files in the repo, so the owner can read and edit it directly.
- Every push to `main` runs the checks and redeploys. A daily scheduled run re-checks the data and upcoming puzzles.
- No server, no database, no accounts, no analytics in v1. If analytics are ever added they must be aggregate only, with no per-user data, and need the owner's go-ahead.
- System font stack (Heebo/Rubik/Assistant when installed): no third-party font requests.

## 11. UI and accessibility

- `<html lang="he" dir="rtl">`; CSS logical properties only.
- Mobile first, native Hebrew keyboard.
- Each chain word shows the phrase that admitted it.
- Labelled input, visible focus, ARIA live region for feedback, dark mode, reduced motion respected.

## 12. Later (not in v1)

- Read-only archive of past puzzles.
- Larger pair database from the Wiktionary import, then regenerate future puzzles.
- End-to-end UI test (Playwright).

## 13. Still open

| Question | Proposed default |
|---|---|
| Code licence for the repository | None for now (all rights reserved). Pair data from Wiktionary is CC BY-SA 4.0 regardless. |
