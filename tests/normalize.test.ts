import { describe, expect, it } from "vitest";
import { clean, isSingleHebrewWord, wordKey } from "@/src/lib/normalize";

describe("normalize", () => {
  it("strips niqqud", () => {
    expect(clean("בַּיִת")).toBe("בית");
  });

  it("treats final and regular letters alike", () => {
    expect(wordKey("שלום")).toBe(wordKey("שלומ"));
    expect(wordKey("ארץ")).toBe("ארצ");
  });

  it("maps ASCII apostrophe and quote to geresh and gershayim", () => {
    expect(clean("ג'ירפה")).toBe("ג׳ירפה");
    expect(clean('צה"ל')).toBe("צה״ל");
  });

  it("accepts exactly one Hebrew word", () => {
    expect(isSingleHebrewWord(" ספר ")).toBe(true);
    expect(isSingleHebrewWord("בית ספר")).toBe(false);
    expect(isSingleHebrewWord("כדור־רגל")).toBe(false);
    expect(isSingleHebrewWord("book")).toBe(false);
    expect(isSingleHebrewWord("")).toBe(false);
  });
});
