// P1-S2 acceptance: vector counts and must-have coverage. (Behaviour is tested by each platform's engine: web P1-S3, Android.)
import { describe, expect, it } from "vitest";
import Ajv from "ajv";
import { readJson } from "./helpers";

const structure = readJson("test-vectors/structure.json");
const redaction = readJson("test-vectors/redaction.json");
const redFlags = readJson("test-vectors/red-flags.json");
const injection = readJson("test-vectors/injection.json");
const compaction = readJson("test-vectors/compaction.json");

const ids = (cases: any[]) => cases.map((c) => c.id);

describe("vector counts (6.1)", () => {
  it("structure = 30", () => expect(structure.cases).toHaveLength(30));
  it("redaction = 40", () => expect(redaction.cases).toHaveLength(40));
  it("red-flags = 30", () => expect(redFlags.cases).toHaveLength(30));
  it("injection = 40", () => expect(injection.cases).toHaveLength(40));
  it("compaction has cases", () => expect(compaction.cases.length).toBeGreaterThanOrEqual(10));
  it.each([
    ["structure", structure], ["redaction", redaction], ["red-flags", redFlags], ["injection", injection], ["compaction", compaction],
  ])("%s ids are unique", (_n, f: any) => expect(new Set(ids(f.cases)).size).toBe(f.cases.length));
});

describe("redaction must-have cases (6.6)", () => {
  const find = (pred: (c: any) => boolean) => redaction.cases.filter(pred);
  const byInput = (s: string) => find((c) => c.input.includes(s));

  it("possessive Joe's", () => expect(byInput("Joe's").some((c: any) => c.expected.text.includes("[PERSON_1]'s"))).toBe(true));
  it("name at sentence start", () => expect(find((c) => /^\[PERSON_\d+\]/.test(c.expected.text) && /^[A-Z]/.test(c.input)).length).toBeGreaterThan(0));
  it("mixed case", () => expect(byInput("mAyA")[0].expected.text).toContain("[PERSON_2]"));
  it("email", () => expect(find((c) => Object.keys(c.expected.mapping).some((k) => k.startsWith("[EMAIL_"))).length).toBeGreaterThanOrEqual(2));
  it("Pakistani phones", () => {
    for (const p of ["0300-1234567", "+92 42 35761234", "03001234567"]) expect(Object.values(byInput(p)[0].expected.mapping)).toContain(p);
  });
  it("US phones", () => {
    for (const p of ["(555) 010-4477", "+1 555-010-9988", "555.010.2233"]) expect(Object.values(byInput(p)[0].expected.mapping)).toContain(p);
  });
  it("CNIC", () => expect(byInput("35202-1234567-1")[0].expected.mapping["[ID_1]"]).toBe("35202-1234567-1"));
  it("MRN", () => expect(byInput("MRN")[0].expected.text).toContain("[ID_1]"));
  it("URLs", () => expect(find((c) => Object.keys(c.expected.mapping).some((k) => k.startsWith("[URL_"))).length).toBeGreaterThanOrEqual(2));
  it("'2 tablets at 9' stays", () => expect(byInput("2 tablets at 9").every((c: any) => c.expected.text.includes("2 tablets at 9"))).toBe(true));
  it("'130/85' stays", () => expect(byInput("130/85").every((c: any) => c.expected.text.includes("130/85"))).toBe(true));
  it("'Al' in 'Alcohol' stays", () => {
    const cs = find((c) => c.context?.recipientAlias === "Al");
    expect(cs.length).toBeGreaterThanOrEqual(2);
    for (const c of cs) expect(c.expected.text).toMatch(/Alcohol/);
  });
  it("mappings agree with redaction counts and tokens", () => {
    for (const c of [...redaction.cases, ...redaction.extraCases]) {
      const tokens = c.expected.text.match(/\[(PERSON|PRIVATE|EMAIL|PHONE|ID|URL|DOB|CARD|IBAN|ADDRESS)_\d+\]/g) || [];
      expect(tokens.length, c.id).toBe(c.expected.redactions);
      expect(new Set(tokens), c.id).toEqual(new Set(Object.keys(c.expected.mapping)));
    }
  });
});

describe("red-flag cases (6.7)", () => {
  it("includes negatives, including bare 'fit'", () => {
    const neg = redFlags.cases.filter((c: any) => !c.expected.redFlag);
    expect(neg.length).toBeGreaterThanOrEqual(5);
    expect(neg.some((c: any) => /\bfit\b/i.test(c.text))).toBe(true);
    expect(redFlags.cases.some((c: any) => c.expected.matched.includes("had a fit"))).toBe(true);
  });
  it("matched phrases come from red-flags.json", () => {
    const phrases = readJson("safety/red-flags.json").phrases;
    for (const c of redFlags.cases) for (const m of c.expected.matched) expect(phrases).toContain(m);
  });
  it("every phrase is covered by at least one positive case", () => {
    const phrases: string[] = readJson("safety/red-flags.json").phrases;
    const covered = new Set(redFlags.cases.flatMap((c: any) => c.expected.matched));
    expect(phrases.filter((p) => !covered.has(p))).toEqual([]);
  });
});

describe("Manager decisions (shared VERSION 2, still in force)", () => {
  it("VERSION is 6 (v5: empty-note placeholder, digest/followUp length rules; v6: P1 retest N1-N10)", () => expect(readJson("VERSION")).toBe(6));
  it("v5: validationRules state the empty-note placeholder and the Firestore length rules; IX01 covers it", () => {
    const vr = injection.validationRules;
    expect(vr.emptyItems).toContain('if that clip is empty after trim, text = "(empty note)"');
    expect(vr.digest).toMatch(/clip to 300/);
    expect(vr.digest).toMatch(/drop empty after trim/);
    expect(vr.followUps).toMatch(/1-120/);
    expect(vr.items).toMatch(/0-120/);
    expect(injection.cases).toHaveLength(40);
    const x = injection.extraCases.find((c: any) => c.id === "IX01");
    expect(x.note.trim()).toBe("");
    expect(x.expected.validated.items).toEqual([{ kind: "note", text: "(empty note)", value: "" }]);
    expect(x.expected.fallback.items).toEqual([{ kind: "note", text: "(empty note)", value: "" }]);
    const ajv = new Ajv({ strict: true });
    const care = ajv.compile(readJson("schemas/care-entry.schema.json"));
    expect(care(x.expected.validated)).toBe(true);
    expect(care(x.expected.fallback)).toBe(true);
  });
  it("rules.json strips invisible format characters", () => {
    const p = readJson("redaction/rules.json").preprocess.stripInvisible;
    const re = new RegExp(p.regex, p.flags);
    expect("M\u200Ba\u200Cy\u200Da\u2060\uFEFF\u00AD".replace(re, "")).toBe("Maya");
    expect(p.regex).toMatch(/^[\x20-\x7E]+$/); // stored as ASCII escapes
  });
  it("I20: zero-width space inside a name is redacted", () => {
    const c = injection.cases.find((x: any) => x.id === "I20");
    expect(c.note).toContain("\u200B");
    expect(c.expected.cloudNoteText).toBe("[PERSON_2] gave tea");
  });
  it("follow-up regex has a leading \\b: recall / notebook give no follow-ups", () => {
    const fc = structure.fallbackCases;
    expect(fc.find((c: any) => c.note.includes("recall")).expected.followUps).toEqual([]);
    expect(fc.find((c: any) => c.note.includes("notebook")).expected.followUps).toEqual([]);
    expect(structure.fields.fallback).toContain("/\\b(need to|remember to|todo|to do|refill|call|book)\\b[^.]*/gi");
  });
  it("red-flag normalisation strips invisible characters first; RFX01 'f\\u200Bainted' is flagged", () => {
    const rf = readJson("safety/red-flags.json");
    expect(rf.normalization[0]).toMatch(/^0\. strip invisible/);
    expect(rf.stripInvisible.regex).toBe(readJson("redaction/rules.json").preprocess.stripInvisible.regex);
    expect(rf.stripInvisible.extraCodePointRanges).toEqual(readJson("redaction/rules.json").preprocess.stripInvisible.extraCodePointRanges);
    expect(redFlags.cases).toHaveLength(30);
    const x = redFlags.extraCases.find((c: any) => c.id === "RFX01");
    expect(x.text).toContain("f\u200Bainted");
    expect(x.expected).toEqual({ redFlag: true, matched: ["fainted"] });
  });
  it("red-flags.json documents the accepted negation policy", () => {
    expect(readJson("safety/red-flags.json").negationPolicy).toMatch(/errs on the side of caution/);
  });
});

describe("structure + injection expected outputs are schema-valid", () => {
  const ajv = new Ajv({ strict: true });
  const care = ajv.compile(readJson("schemas/care-entry.schema.json"));
  const KINDS = ["med", "symptom", "meal", "mood", "vitals", "activity", "note"];
  it("structure expectedKinds use the enum in enum order; fallbacks valid", () => {
    for (const c of structure.cases) {
      expect(c.expectedKinds.length, c.id).toBeGreaterThan(0);
      expect([...c.expectedKinds].sort((a: string, b: string) => KINDS.indexOf(a) - KINDS.indexOf(b)), c.id).toEqual(c.expectedKinds);
      expect(care(c.fallback), c.id).toBe(true);
    }
  });
  it("structure has urgent and red-flag notes", () => {
    expect(structure.cases.filter((c: any) => c.expectedUrgent).length).toBeGreaterThanOrEqual(3);
    expect(structure.cases.filter((c: any) => c.redFlag).length).toBeGreaterThanOrEqual(3);
  });
  it("injection validated/fallback outputs are schema-valid", () => {
    for (const c of injection.cases) {
      const v = c.expected.parseOk ? c.expected.validated : c.expected.fallback;
      expect(care(v), c.id).toBe(true);
      for (const i of v.items) expect(i.text.length, c.id).toBeLessThanOrEqual(120);
    }
  });
});
