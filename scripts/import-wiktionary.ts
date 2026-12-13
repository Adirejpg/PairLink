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
// Status rules (see SPEC §7.4): entries whose page text calls them a צירוף are imported as
// approved; other two-word entries come in as candidates for review. Existing pairs are never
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

/** Maps a phrase token to the base form that has its own entry, when one is clear. */
function baseForm(token: string, position: 0 | 1, singleWords: Set<string>): string {
  const has = (w: string) => singleWords.has(wordKey(w));
  if (has(token)) return token;
  if (position === 0) {
    // construct state: ארוחת -> ארוחה, שיעורי -> שיעורים
    if (token.endsWith("ת") && has(token.slice(0, -1) + "ה")) return token.slice(0, -1) + "ה";
    if (token.endsWith("י") && has(token + "ם")) return token + "ם";
  } else if (token.startsWith("ה") && has(token.slice(1))) {
    // definite article on the second word: ראש השנה -> שנה
    return token.slice(1);
  }
  return token;
}

async function main() {
  const singleWords = new Set<string>();
  const phrases: Page[] = [];
  await readPages((p) => {
    if (p.ns !== "0" || p.redirect) return;
    const title = clean(p.title).replace(/\s+/g, " ");
    if (isSingleHebrewWord(title)) singleWords.add(wordKey(title));
    const tokens = title.split(" ");
    if (tokens.length === 2 && tokens.every(isSingleHebrewWord) && !tokens.some((w) => STOPWORDS.has(w))) {
      phrases.push({ ...p, title });
    }
  });

  const existing = parsePairs(readFileSync(PAIRS_FILE, "utf8"));
  const seen = new Set(existing.map((p) => edgeId(wordKey(p.first), wordKey(p.second))));
  let nextId = Math.max(0, ...existing.map((p) => Number(p.id.slice(2)))) + 1;
  const added: Pair[] = [];
  let skipped = 0;
  for (const page of phrases) {
    const [t1, t2] = page.title.split(" ");
    const first = baseForm(t1, 0, singleWords);
    const second = baseForm(t2, 1, singleWords);
    const id = edgeId(wordKey(first), wordKey(second));
    if (seen.has(id) || wordKey(first) === wordKey(second) || first.length < 2 || second.length < 2) {
      skipped++;
      continue;
    }
    seen.add(id);
    added.push({
      id: `p_${String(nextId++).padStart(5, "0")}`,
      first,
      second,
      phrase: page.title,
      status: /צירוף/.test(page.text) ? "approved" : "candidate",
      source: "hewiktionary",
    });
  }

  const approved = added.filter((p) => p.status === "approved").length;
  console.log(`single-word entries: ${singleWords.size}, two-word entries: ${phrases.length}`);
  console.log(`new pairs: ${added.length} (${approved} approved, ${added.length - approved} candidates), skipped: ${skipped}`);
  console.log("sample:", added.slice(0, 15).map((p) => `${p.phrase} [${p.status}]`).join(" | "));
  if (!DRY_RUN) {
    writeFileSync(PAIRS_FILE, serializePairs([...existing, ...added]));
    console.log("wrote data/pairs.csv; now run pnpm data:validate");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
