// Imports two-word phrase entries from a Hebrew Wiktionary dump into data/pairs.csv.
//
// Download hewiktionary-latest-pages-articles.xml.bz2 from https://dumps.wikimedia.org/hewiktionary/latest/
// then run:
//   bzcat hewiktionary-latest-pages-articles.xml.bz2 | pnpm data:import-wiktionary
//   bzcat ... | pnpm data:import-wiktionary --dry-run    # print a summary, write nothing
//
// Wiktionary content is CC BY-SA 4.0: imported pairs get source=hewiktionary, and the site
// shows the attribution automatically once any such pair is in the data.
//
// Status rules (see SPEC §7.4): noun phrases (part of speech צירוף, not a verb phrase) are
// imported as approved; other two-word entries come in as candidates for review. The full
// spelling (כתיב מלא) is used where the entry gives it. Existing pairs are never
// changed or duplicated. This script has not yet been run against a real dump: check the
// summary and a sample of the output before committing.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { type Pair, parsePairs, serializePairs } from "../src/lib/data";
import { edgeId } from "../src/lib/graph";
import { clean, isSingleHebrewWord, wordKey } from "../src/lib/normalize";

const DRY_RUN = process.argv.includes("--dry-run");
const PAIRS_FILE = path.join(process.cwd(), "data", "pairs.csv");

// Function words that make a "phrase" grammatical rather than a compound.
const STOPWORDS = new Set(
  "של על את עם לא כל זה זו זאת אל מן מה מי כי אם או גם רק עוד כבר יש אין הוא היא הם הן אני אתה את אנחנו לו לה לי שלא אשר".split(" "),
);

interface Page {
  title: string;
  ns: string;
  redirect: boolean;
  text: string;
}

async function readPages(onPage: (p: Page) => void): Promise<void> {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let cur: Page | null = null;
  let inText = false;
  for await (const line of rl) {
    if (line.includes("<page>")) cur = { title: "", ns: "", redirect: false, text: "" };
    if (!cur) continue;
    const t = line.match(/<title>(.*)<\/title>/);
    if (t) cur.title = decode(t[1]);
    const n = line.match(/<ns>(\d+)<\/ns>/);
    if (n) cur.ns = n[1];
    if (line.includes("<redirect")) cur.redirect = true;
    if (line.includes("<text")) inText = true;
    if (inText) cur.text += line + "\n";
    if (line.includes("</text>")) inText = false;
    if (line.includes("</page>")) {
      onPage(cur);
      cur = null;
      inText = false;
    }
  }
}

function decode(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

/**
 * Wiktionary titles use the spelling without vowel letters (אויר, תקוה); players type the full
 * spelling (אוויר, תקווה). Entries give the full spelling in the grammar box as "כתיב מלא".
 */
function fullSpelling(text: string): string | null {
  const m = text.match(/כתיב מלא\s*=\s*([^|\n}]+)/);
  if (!m) return null;
  const v = clean(m[1].replace(/\[\[|\]\]|'{2,}/g, "")).replace(/\s+/g, " ").trim();
  return v || null;
}

/** The part of speech from the grammar box, e.g. "צירוף שמני". */
function partOfSpeech(text: string): string | null {
  const m = text.match(/חלק דיבר\s*=\s*([^|\n}]+)/);
  return m ? clean(m[1].replace(/\[\[|\]\]/g, "")).trim() || null : null;
}

/** Single-word entries: full spellings, plus a map from the spelling without vowel letters. */
interface Lexicon {
  full: Set<string>;
  fromShort: Map<string, string>;
}

const known = (lex: Lexicon, w: string) => lex.full.has(wordKey(w)) || lex.fromShort.has(wordKey(w));
/** The full spelling of a known word (משקפים -> משקפיים), or the word as given. */
const toFull = (lex: Lexicon, w: string) => lex.fromShort.get(wordKey(w)) ?? w;

/** Maps a phrase token to the base form that has its own entry, when one is clear. */
function baseForm(token: string, position: 0 | 1, lex: Lexicon): string {
  if (known(lex, token)) return toFull(lex, token);
  if (position === 0) {
    // construct state: ארוחת -> ארוחה, שיעורי -> שיעורים
    if (token.endsWith("ת") && known(lex, token.slice(0, -1) + "ה")) return toFull(lex, token.slice(0, -1) + "ה");
    if (token.endsWith("י") && known(lex, token + "ם")) return toFull(lex, token + "ם");
  } else if (token.startsWith("ה") && known(lex, token.slice(1))) {
    // definite article on the second word: ראש השנה -> שנה
    return toFull(lex, token.slice(1));
  }
  return token;
}

/**
 * "בטל בששים", "שמח לאיד", "סדום ועמורה": a preposition or "and" glued to the second word makes
 * it no compound. Only checked when the second word has no entry of its own (ועד, בית are fine).
 */
function hasGluedPreposition(token: string, lex: Lexicon): boolean {
  return /^[בלכו]/.test(token) && !known(lex, token);
}

async function main() {
  const lex: Lexicon = { full: new Set(), fromShort: new Map() };
  const phrases: { title: string; text: string }[] = [];
  let withFull = 0;
  await readPages((p) => {
    if (p.ns !== "0" || p.redirect) return;
    const raw = clean(p.title).replace(/\s+/g, " ");
    const full = fullSpelling(p.text);
    // Use the full spelling when the entry gives one with the same number of words.
    const title = full && full.split(" ").length === raw.split(" ").length ? full : raw;
    if (title !== raw) withFull++;
    if (isSingleHebrewWord(title)) {
      lex.full.add(wordKey(title));
      if (wordKey(raw) !== wordKey(title) && !lex.fromShort.has(wordKey(raw))) lex.fromShort.set(wordKey(raw), title);
    }
    const tokens = title.split(" ");
    if (tokens.length === 2 && tokens.every(isSingleHebrewWord) && !tokens.some((w) => STOPWORDS.has(w))) {
      phrases.push({ title, text: p.text });
    }
  });

  const existing = parsePairs(readFileSync(PAIRS_FILE, "utf8"));
  // Words already in the game are known words too (so "גלגל הצלה" keeps הצלה, not צלה).
  for (const p of existing) for (const w of [p.first, p.second]) lex.full.add(wordKey(w));
  // A full spelling is never rewritten as another word.
  for (const k of lex.full) lex.fromShort.delete(k);
  const seen = new Set(existing.map((p) => edgeId(wordKey(p.first), wordKey(p.second))));
  let nextId = Math.max(0, ...existing.map((p) => Number(p.id.slice(2)))) + 1;
  const added: Pair[] = [];
  const posCounts = new Map<string, number>();
  let skipped = 0;
  let prepositions = 0;
  for (const page of phrases) {
    const [t1, t2] = page.title.split(" ");
    if (hasGluedPreposition(t2, lex)) {
      prepositions++;
      continue;
    }
    const first = baseForm(t1, 0, lex);
    const second = baseForm(t2, 1, lex);
    const id = edgeId(wordKey(first), wordKey(second));
    if (seen.has(id) || wordKey(first) === wordKey(second) || first.length < 2 || second.length < 2) {
      skipped++;
      continue;
    }
    seen.add(id);
    const pos = partOfSpeech(page.text);
    posCounts.set(pos ?? "(none)", (posCounts.get(pos ?? "(none)") ?? 0) + 1);
    // Noun phrases are the compounds the game wants; verb phrases ("הלך רכיל") are left for review.
    // Wiktionary labels two-word compounds "שם־עצם" (or "שם עצם") and other phrases "צרף".
    const approved = pos
      ? /שם[־\- ]?עצם|צרף|צירוף/.test(pos) && !/פועל/.test(pos)
      : /צירוף/.test(page.text);
    added.push({
      id: `p_${String(nextId++).padStart(5, "0")}`,
      first,
      second,
      phrase: page.title,
      status: approved ? "approved" : "candidate",
      source: "hewiktionary",
    });
  }

  const approvedCount = added.filter((p) => p.status === "approved").length;
  const topPos = [...posCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log(`single-word entries: ${lex.full.size}, two-word entries: ${phrases.length}, full spellings used: ${withFull}`);
  console.log(`new pairs: ${added.length} (${approvedCount} approved, ${added.length - approvedCount} candidates), skipped: ${skipped}, glued prepositions: ${prepositions}`);
  console.log("parts of speech:", topPos.map(([k, n]) => `${k}: ${n}`).join(" | "));
  const sample = added.filter((p) => p.status === "approved");
  const step = Math.max(1, Math.floor(sample.length / 40));
  console.log("approved sample:", sample.filter((_, i) => i % step === 0).slice(0, 40).map((p) => p.phrase).join(" | "));
  if (!DRY_RUN) {
    writeFileSync(PAIRS_FILE, serializePairs([...existing, ...added]));
    console.log("wrote data/pairs.csv; now run pnpm data:validate");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
