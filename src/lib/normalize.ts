// Hebrew input normalization (SPEC §5). Every comparison of words goes through here.

const MARKS = /[֑-ֽֿ-ׇ]/g; // niqqud + cantillation, maqaf (U+05BE) kept so it can be rejected
const FINALS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
const TO_FINAL: Record<string, string> = { כ: "ך", מ: "ם", נ: "ן", פ: "ף", צ: "ץ" };
const HEBREW_WORD = /^[א-ת׳״]+$/;

/** Cleans what the player typed: NFC, no marks, Hebrew geresh/gershayim, trimmed. */
export function clean(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(MARKS, "")
    .replace(/'/g, "׳")
    .replace(/"/g, "״")
    .trim();
}

/** True when the cleaned input is exactly one Hebrew word (no spaces, maqaf or hyphen). */
export function isSingleHebrewWord(raw: string): boolean {
  const c = clean(raw);
  return c.length > 0 && HEBREW_WORD.test(c);
}

/** Comparison key: cleaned, with every final letter mapped to its regular form. */
export function wordKey(raw: string): string {
  return [...clean(raw)].map((ch) => FINALS[ch] ?? ch).join("");
}

/** Writes the last letter of a key in its final form, for display of a key. */
export function withFinalLetter(key: string): string {
  if (!key) return key;
  const last = key[key.length - 1];
  return key.slice(0, -1) + (TO_FINAL[last] ?? last);
}
