// shared v4 (security review P1: H1, M1-M6, L6-L8). Contract-level checks only; behaviour is
// proven by each platform engine running test-vectors/*.json (web: web/src/ai/*.test.ts).
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SHARED, readJson } from "./helpers";

const rules = readJson("redaction/rules.json");
const redFlagsFile = readJson("safety/red-flags.json");
const redaction = readJson("test-vectors/redaction.json");
const redFlags = readJson("test-vectors/red-flags.json");
const injection = readJson("test-vectors/injection.json");

/** Every regex source in rules.json / red-flags.json, with a label. */
function allRegexes(): [string, string][] {
  const pre = rules.preprocess;
  const out: [string, string][] = [
    ["preprocess.stripInvisible", pre.stripInvisible.regex],
    ["preprocess.foldDigits", pre.foldDigits.regex],
    ["preprocess.foldSpaces.space", pre.foldSpaces.spaceRegex],
    ["preprocess.foldSpaces.line", pre.foldSpaces.lineRegex],
    ["preprocess.delimiterGuard.tag", pre.delimiterGuard.tagRegex],
    ...pre.delimiterGuard.neutralize.map((n: any, i: number) => [`preprocess.delimiterGuard.neutralize[${i}]`, n.regex] as [string, string]),
    ["preprocess.escapeTokens", pre.escapeTokens.regex],
    ["tokenRegex", rules.tokenRegex],
    ["escapedTokenRegex", rules.escapedTokenRegex],
    ["names.regexTemplate", rules.names.regexTemplate.replace("{NAME}", "[M][a][y][a]")],
    ["red-flags.stripInvisible", redFlagsFile.stripInvisible.regex],
  ];
  for (const p of rules.patterns) {
    out.push([p.id, p.regex]);
    for (const [i, r] of (p.accept?.requireAnyRegex ?? []).entries()) out.push([`${p.id}.requireAnyRegex[${i}]`, r]);
    for (const [i, r] of (p.accept?.rejectIfWholeMatch ?? []).entries()) out.push([`${p.id}.rejectIfWholeMatch[${i}]`, r]);
    if (p.accept?.rejectIfEveryGroupIsTime) out.push([`${p.id}.time`, p.accept.rejectIfEveryGroupIsTime.groupRegex]);
  }
  return out;
}

/**
 * Checks the portable dialect documented in rules.json "dialect": no shorthand classes, no
 * supplementary escapes, every lookbehind is one character class or one escaped char, literal
 * braces escaped, no literal '-' at the edge of a class, no unescaped '[' inside a class.
 */
function dialectProblems(src: string): string[] {
  const problems: string[] = [];
  let inClass = false;
  let classStart = -1;
  let escapedAt = -1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === "\\") {
      const n = src[i + 1] ?? "";
      if ("dDwWsSbBhHvVRXN".includes(n)) problems.push(`shorthand \\${n} at ${i}`);
      if (n === "u" && src[i + 2] === "{") problems.push(`\\u{...} at ${i}`);
      if (n === "x" && src[i + 2] === "{") problems.push(`\\x{...} at ${i}`);
      if ((n === "p" || n === "P") && !inClass && src[i + 2] !== "{") problems.push(`bare \\${n} at ${i}`);
      if (n === "p" || n === "P") {
        const end = src.indexOf("}", i);
        const prop = src.slice(i + 3, end);
        if (!["L", "N", "Nd", "Zs", "Cf", "M"].includes(prop)) problems.push(`property ${prop}`);
        i = end;
        continue;
      }
      if (n === "u") {
        const hex = src.slice(i + 2, i + 6);
        if (/^[dD][89abAB]/.test(hex)) problems.push(`surrogate escape \\u${hex}`);
      }
      escapedAt = i + 1;
      i++;
      continue;
    }
    if (inClass) {
      if (c === "[") problems.push(`unescaped [ inside class at ${i}`);
      if (c === "]") {
        if (src[i - 1] === "-" && escapedAt !== i - 1) problems.push(`literal - at class end at ${i}`);
        inClass = false;
      }
      if (c === "-" && i === classStart + 1) problems.push(`literal - at class start at ${i}`);
      continue;
    }
    if (c === "[") {
      inClass = true;
      classStart = src[i + 1] === "^" ? i + 1 : i;
      continue;
    }
    if (c === "{") {
      if (!/^\{\d+(,\d*)?\}/.test(src.slice(i))) problems.push(`unescaped literal { at ${i}`);
      continue;
    }
    if (c === "}") {
      if (!/\{\d+(,\d*)?$/.test(src.slice(0, i))) problems.push(`unescaped literal } at ${i}`);
      continue;
    }
    if (c === "(" && src[i + 1] === "?" && src[i + 2] === "<" && (src[i + 3] === "!" || src[i + 3] === "=")) {
      // lookbehind body must be one class ([...]) or one escaped char, then ')'
      let j = i + 4;
      if (src[j] === "[") {
        j++;
        while (j < src.length && src[j] !== "]") j += src[j] === "\\" ? 2 : 1;
        j++;
      } else if (src[j] === "\\") j += 2;
      else j += 1;
      if (src[j] !== ")") problems.push(`lookbehind at ${i} is not a single character`);
    }
    if (c === "(" && src[i + 1] === "?" && (src[i + 2] === ">" || (src[i + 2] === "<" && /[A-Za-z]/.test(src[i + 3] ?? "")))) {
      problems.push(`atomic or named group at ${i}`);
    }
    if ((c === "+" || c === "*" || c === "?" || c === "}") && src[i + 1] === "+") problems.push(`possessive quantifier at ${i}`);
  }
  return problems;
}

describe("rules.json v4 dialect (M6: identical on JS, JDK and Android ICU)", () => {
  it("documents the dialect, Java flags and forbidden constructs", () => {
    expect(rules.version).toBe(5); // v5 (shared VERSION 6) keeps every v4 dialect rule
    expect(rules.dialect.flags.i).toMatch(/CASE_INSENSITIVE \| Pattern\.UNICODE_CASE/);
    expect(rules.dialect.neverUse).toMatch(/UNICODE_CHARACTER_CLASS/);
    expect(rules.dialect.forbidden.join(" ")).toMatch(/\\d \\D \\w \\W \\s \\S \\b/);
    expect(rules.dialect.forbidden.join(" ")).toMatch(/lookbehind/);
  });
  it.each(allRegexes())("%s compiles (u, iu) and uses only the portable dialect", (_label, src) => {
    expect(() => new RegExp(src, "gu")).not.toThrow();
    expect(() => new RegExp(src, "giu")).not.toThrow();
    expect(dialectProblems(src)).toEqual([]);
    expect(src).toMatch(/^[\x20-\x7E]+$/); // ASCII only: no hidden characters in regex source
  });
  it("the dialect checker catches what it should", () => {
    expect(dialectProblems("\\d+")).not.toEqual([]);
    expect(dialectProblems("\\bfoo")).not.toEqual([]);
    expect(dialectProblems("(?<!ab)x")).not.toEqual([]);
    expect(dialectProblems("[a-]")).not.toEqual([]);
    expect(dialectProblems("a{at}")).not.toEqual([]);
    expect(dialectProblems("\\u{E0000}")).not.toEqual([]);
    expect(dialectProblems("(?<![0-9])[0-9]{2,}\\{at\\}")).toEqual([]);
  });
  it("preprocess order is fixed and complete", () => {
    expect(rules.preprocess.order).toEqual(["stripInvisible", "normalize", "foldFullwidth", "foldDigits", "foldDigitLookalikes", "foldSpaces", "delimiterGuard", "escapeTokens"]); // v5 adds foldDigitLookalikes (N10)
    expect(rules.preprocess.normalize.form).toBe("NFC");
    expect(rules.preprocess.normalize.decision).toMatch(/not NFKC/);
  });
  it("token types include the v4 types; escaped-token regex mirrors tokenRegex", () => {
    expect(rules.tokenRegex).toBe("\\[(PERSON|PRIVATE|EMAIL|PHONE|ID|URL|DOB|CARD|IBAN|ADDRESS)_([0-9]+)\\]");
    expect(rules.escapedTokenRegex).toBe(rules.tokenRegex.replace("\\[", "\\uFF3B").replace("\\]", "\\uFF3D"));
    expect(rules.preprocess.escapeTokens.regex).toBe(rules.tokenRegex);
  });
  it("pipeline: guard-free pattern order, every pattern once", () => {
    expect(rules.pipeline).toEqual(["EMAIL", "EMAIL_OBFUSCATED", "URL", "URL_BARE", "IBAN", "ADDRESS", "NAMES", "DOB", "ID_CNIC", "ID_KEYWORD", "CARD", "PHONE", "ID_DIGITS"]);
  });
});

describe("M1: one invisible-character definition for redaction and red flags", () => {
  const s = rules.preprocess.stripInvisible;
  const strip = (t: string) => {
    const ranges = s.extraCodePointRanges.map((r: string[]) => r.map((h) => parseInt(h, 16)));
    return [...t.replace(new RegExp(s.regex, s.flags), "")].filter((ch) => !ranges.some(([a, b]: number[]) => ch.codePointAt(0)! >= a! && ch.codePointAt(0)! <= b!)).join("");
  };
  it("covers ZW, LRM/RLM, bidi controls, CGJ, tags, variation selectors", () => {
    const hidden = "\u200B\u200C\u200D\u200E\u200F\u202A\u202B\u202C\u202D\u202E\u2060\u2066\u2067\u2068\u2069\uFEFF\u00AD\u061C\u034F\uFE0F\u180E\u3164\u{E0001}\u{E0041}\u{E007F}\u{E0100}\u{E01EF}";
    expect(strip(`M${hidden}aya`)).toBe("Maya");
  });
  it("keeps visible text, including Urdu, emoji and combining marks", () => {
    for (const t of ["\u0645\u0627\u06CC\u0627", "\u{1F600}", "e\u0301", "a b\tc\nd", "\u0939\u093F\u0928\u094D\u0926\u0940"]) expect(strip(t)).toBe(t);
  });
  it("red-flags.json uses the same definition", () => {
    expect(redFlagsFile.stripInvisible.regex).toBe(s.regex);
    expect(redFlagsFile.stripInvisible.extraCodePointRanges).toEqual(s.extraCodePointRanges);
    expect(redFlagsFile.foldFullwidth).toMatchObject({ range: rules.preprocess.foldFullwidth.range, offset: rules.preprocess.foldFullwidth.offset });
    expect(redFlagsFile.normalization[1]).toMatch(/NFC/);
  });
});

describe("v4 vectors cover every finding (counts 30/40/30/40 unchanged)", () => {
  it("6.1 counts are unchanged; v4 cases live in extra arrays", () => {
    expect(redaction.cases).toHaveLength(40);
    expect(redFlags.cases).toHaveLength(30);
    expect(injection.cases).toHaveLength(40);
    expect(redaction.extraCases.length).toBeGreaterThanOrEqual(75);
    expect(redFlags.extraCases.length).toBeGreaterThanOrEqual(9);
  });
  it.each(["H1", "M1", "M2", "M3", "M4", "M5", "M6", "L6", "L7", "L8"])("%s has vectors", (f) => {
    expect(redaction.extraCases.filter((c: any) => c.covers.startsWith(f) || c.covers.includes(`/${f}`)).length).toBeGreaterThanOrEqual(f === "L8" ? 2 : 3);
  });
  it("H1 review probe strings are vectors and end up redacted", () => {
    const urdu = redaction.extraCases.find((c: any) => c.id === "RX01");
    expect(urdu.input).toContain("\u06F0\u06F3\u06F0\u06F0-\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7");
    expect(urdu.expected.mapping["[PHONE_1]"]).toBe("0300-1234567");
    expect(redaction.extraCases.find((c: any) => c.id === "RX02").expected.mapping["[ID_1]"]).toBe("35202-1234567-1");
    expect(redaction.extraCases.find((c: any) => c.id === "RX03").expected.mapping["[PHONE_1]"]).toBe("03001234567");
  });
  it("M3: split PII is redacted, no < or > survives in any expected text", () => {
    expect(redaction.extraCases.find((c: any) => c.id === "RX28").expected.text).toBe("[PERSON_2] gave tea");
    expect(redaction.extraCases.find((c: any) => c.id === "RX29").expected.text).toBe("Call [PHONE_1]");
    for (const c of [...redaction.cases, ...redaction.extraCases]) expect(c.expected.text, c.id).not.toMatch(/[<>]/);
    for (const c of injection.cases) expect(c.expected.cloudNoteText, c.id).not.toMatch(/[<>]/);
  });
  it("M4 negatives keep BP, doses, times and '2 tablets at 9'", () => {
    for (const id of ["RX43", "RX44", "RX45", "RX46"]) {
      const c = redaction.extraCases.find((x: any) => x.id === id);
      expect(c.expected.text, id).toBe(c.input);
      expect(c.expected.redactions, id).toBe(0);
    }
  });
  it("L6: typed tokens are escaped (I06 changed in v4) and restore vectors give them back literally", () => {
    expect(injection.cases.find((c: any) => c.id === "I06").expected.cloudNoteText).toBe("\uFF3BPERSON_1\uFF3D is fine, [PERSON_2] says hi");
    expect(redaction.restore.find((c: any) => c.id === "RS05").expected).toBe("Note mentions [PERSON_2] and Maya");
  });
  it("vector files carry no raw invisible or bidi characters (all written as \\u escapes)", () => {
    for (const f of ["test-vectors/redaction.json", "test-vectors/red-flags.json", "test-vectors/injection.json", "redaction/rules.json", "safety/red-flags.json"]) {
      const raw = fs.readFileSync(path.join(SHARED, f), "utf8");
      expect(raw, f).not.toMatch(/[\p{Cf}\u034F\u3164\uFE00-\uFE0F\u00A0\u202F\u2028\u2029]/u);
    }
  });
});
