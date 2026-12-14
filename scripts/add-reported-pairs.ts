// Applies open "missing pair" reports to data/pairs.csv and writes a pull request body.
//   gh api "repos/OWNER/REPO/issues?state=open&labels=missing-pair&per_page=100" > issues.json
//   pnpm -s data:add-reported issues.json pr-body.md
// Run by .github/workflows/missing-pairs.yml. Reports are untrusted: the body only ever shows
// words that passed the Hebrew-word checks, and nothing reaches main until a person merges.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parsePairs, serializePairs } from "../src/lib/data";
import { type Outcome, type ReportIssue, applyReport, parseReport } from "../src/lib/reports";

const [issuesFile, bodyFile] = process.argv.slice(2);
if (!issuesFile || !bodyFile) {
  console.error("usage: add-reported-pairs <issues.json> <pr-body.md>");
  process.exit(2);
}
const PAIRS_FILE = path.join(process.cwd(), "data", "pairs.csv");
const MAX_REPORTS = 50; // one run never takes more than this

const raw = JSON.parse(readFileSync(issuesFile, "utf8")) as (ReportIssue & { pull_request?: unknown })[];
const issues = raw.filter((i) => !i.pull_request).sort((a, b) => a.number - b.number).slice(0, MAX_REPORTS);
const before = readFileSync(PAIRS_FILE, "utf8");
const pairs = parsePairs(before);

const done: string[] = [];
const look: string[] = [];
const closes: number[] = [];
for (const issue of issues) {
  const out: Outcome = applyReport(parseReport(issue.body), pairs, "player-report");
  const ref = `#${issue.number}`;
  switch (out.kind) {
    case "added":
      done.push(`- ${ref}: added **${out.pair.phrase}** (${out.pair.first} + ${out.pair.second})${out.note ? `, ${out.note}` : ""}`);
      closes.push(issue.number);
      break;
    case "approved":
      done.push(`- ${ref}: approved **${out.pair.phrase}**, which was waiting as a candidate`);
      closes.push(issue.number);
      break;
    case "present":
      done.push(`- ${ref}: **${out.pair.phrase}** is already in the game, so this report just closes`);
      closes.push(issue.number);
      break;
    case "rejected-before":
      look.push(`- ${ref}: **${out.pair.phrase}** was rejected before (${out.pair.id}); left as it is`);
      break;
    case "invalid":
      look.push(`- ${ref}: not added, ${out.reason}`);
      break;
  }
}

const after = serializePairs(pairs);
if (after !== before) writeFileSync(PAIRS_FILE, after);

const lines = [
  "Pairs from the in-game missing-pair reports. Each one is a player's suggestion: check that each is a real phrase before merging. To leave one out, close its report: this pull request is rebuilt from the open reports.",
  "",
];
if (done.length) lines.push("**Ready**", "", ...done, "");
if (look.length) lines.push("**Needs a look** (these reports stay open)", "", ...look, "");
lines.push(...closes.map((n) => `Closes #${n}`));
writeFileSync(bodyFile, lines.join("\n") + "\n");
console.log(`reports: ${issues.length}, ready: ${done.length}, needs a look: ${look.length}, pairs changed: ${after !== before}`);
