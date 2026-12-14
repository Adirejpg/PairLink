import { describe, expect, it } from "vitest";
import type { Pair } from "../src/lib/data";
import { applyReport, baseFor, parseReport, tidy } from "../src/lib/reports";

const body = (phrase: string, typed = "_No response_", chain = "_No response_") =>
  `### הצירוף (the phrase)\n\n${phrase}\n\n### המילה שהקלדתי (the word I typed)\n\n${typed}\n\n### השרשרת באותו רגע (the chain at that moment)\n\n${chain}\n\n### הערות (notes)\n\n_No response_`;

const seed = (): Pair[] => [
  { id: "p_00001", first: "רכב", second: "חשמלי", phrase: "רכב חשמלי", status: "approved", source: "t" },
  { id: "p_00002", first: "הפסקה", second: "חשמל", phrase: "הפסקת חשמל", status: "approved", source: "t" },
  { id: "p_00003", first: "כלי", second: "רכב", phrase: "כלי רכב", status: "approved", source: "t" },
  { id: "p_00004", first: "כלי", second: "זמר", phrase: "כלי זמר", status: "candidate", source: "t" },
  { id: "p_00005", first: "כלי", second: "שקר", phrase: "כלי שקר", status: "rejected", source: "t" },
];

describe("parseReport", () => {
  it("reads the issue form fields", () => {
    expect(parseReport(body("כלי בית", "בית", "רכב · כלי"))).toEqual({ phrase: "כלי בית", typed: "בית", chain: ["רכב", "כלי"] });
  });
  it("treats missing answers as empty", () => {
    expect(parseReport(body("רכב ספורט"))).toEqual({ phrase: "רכב ספורט", typed: "", chain: [] });
    expect(parseReport(null)).toEqual({ phrase: "", typed: "", chain: [] });
  });
});

describe("tidy and baseFor", () => {
  it("turns maqaf and hyphens into spaces and drops edge punctuation", () => {
    expect(tidy("״רכב-ספורט!״")).toBe("רכב ספורט");
    expect(tidy("בית־ספר")).toBe("בית ספר");
  });
  it("maps construct state and the article back to a chain word", () => {
    expect(baseFor("הפסקת", ["הפסקה"])).toBe("הפסקה");
    expect(baseFor("הארץ", ["ארץ"])).toBe("ארץ");
    expect(baseFor("ספורט", ["רכב"])).toBe("ספורט");
  });
});

describe("applyReport", () => {
  it("adds a new pair as approved with the next id", () => {
    const pairs = seed();
    const out = applyReport(parseReport(body("כלי בית", "בית", "רכב · כלי")), pairs, "player-report");
    expect(out).toMatchObject({ kind: "added", pair: { id: "p_00006", first: "כלי", second: "בית", phrase: "כלי בית" } });
    expect(pairs).toHaveLength(6);
  });
  it("uses the chain word behind a construct form", () => {
    const pairs = seed();
    const out = applyReport(parseReport(body("הפסקת קפה", "קפה", "רכב · חשמל · הפסקה")), pairs, "r");
    expect(out).toMatchObject({ kind: "added", pair: { first: "הפסקה", second: "קפה", phrase: "הפסקת קפה" } });
  });
  it("approves a candidate, and leaves approved and rejected pairs alone", () => {
    const pairs = seed();
    expect(applyReport(parseReport(body("זמר כלי")), pairs, "r")).toMatchObject({ kind: "approved", pair: { id: "p_00004" } });
    expect(pairs[3].status).toBe("approved");
    expect(applyReport(parseReport(body("רכב חשמלי")), pairs, "r").kind).toBe("present");
    expect(applyReport(parseReport(body("כלי שקר")), pairs, "r").kind).toBe("rejected-before");
    expect(pairs).toHaveLength(5);
  });
  it("refuses anything that is not two different Hebrew words", () => {
    for (const p of ["רכב", "רכב ספורט חדש", "car sport", "רכב רכב", ""]) {
      expect(applyReport(parseReport(body(p)), seed(), "r").kind).toBe("invalid");
    }
  });
});
