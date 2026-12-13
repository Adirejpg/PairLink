// Link to the "missing pair" issue form on GitHub. Nothing about the player is sent:
// the form opens prefilled with the word and chain, and the player decides whether to submit.
export const REPO_URL = "https://github.com/Adirejpg/PairLink";

export function missingPairUrl(word?: string, chain?: string[]): string {
  const q = new URLSearchParams({ template: "missing-pair.yml" });
  if (word) {
    q.set("title", `חסר צירוף: ${word}`);
    q.set("word", word);
  }
  if (chain?.length) q.set("chain", chain.join(" · "));
  return `${REPO_URL}/issues/new?${q.toString()}`;
}
