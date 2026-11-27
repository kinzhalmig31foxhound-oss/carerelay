// shared v6 (security review P1 retest: N1-N5, N7, N8, N10; rules.json v5). Contract-level checks only;
// behaviour is proven by each platform engine running test-vectors/redaction.json (web: web/src/ai/*.test.ts).
import { describe, expect, it } from "vitest";
import { readJson } from "./helpers";

const rules = readJson("redaction/rules.json");
const redFlagsFile = readJson("safety/red-flags.json");
const redaction = readJson("test-vectors/redaction.json");
const pre = rules.preprocess;
const lv = rules.names.letterVariants;

/** rules.json nameEscaping for simple sample names (letters, spaces, Arabic-script variants). */
function sampleNameRegex(name: string): string {
  const groups = new Map<number, number[]>();
  for (const g of lv.groups) for (const h of g) groups.set(parseInt(h, 16), g.map((x: string) => parseInt(x, 16)));
  const esc = (cp: number) => `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;
  const [from, to] = lv.optionalMarks.appliesAfterRange.map((h: string) => parseInt(h, 16));
  let out = "";
  for (const ch of name) {
    const cp = ch.codePointAt(0)!;
    if (ch === " ") { out += "[\\t\\n\\x0B\\f\\r ]+"; continue; }
    const g = groups.get(cp);
    out += g ? `[${g.map(esc).join("")}]` : /[.()]/.test(ch) ? `\\${ch}` : `[${ch}]`;
    if (cp >= from && cp <= to) out += lv.optionalMarks.regex;
  }
  return rules.names.regexTemplate.replace("{NAME}", out);
}

/** Every regex source in rules.json / red-flags.json (v5), with a label and flags. */
function allRegexes(): [string, string, string][] {
  const out: [string, string, string][] = [
    ["preprocess.stripInvisible", pre.stripInvisible.regex, pre.stripInvisible.flags],
    ["preprocess.foldDigits", pre.foldDigits.regex, pre.foldDigits.flags],
    ["preprocess.foldDigitLookalikes.keep", pre.foldDigitLookalikes.keepIfPrecededByRegex, "u"],
    ["preprocess.foldSpaces.space", pre.foldSpaces.spaceRegex, pre.foldSpaces.flags],
    ["preprocess.foldSpaces.line", pre.foldSpaces.lineRegex, pre.foldSpaces.flags],
    ["preprocess.delimiterGuard.tag", pre.delimiterGuard.tagRegex, pre.delimiterGuard.tagFlags],
    ...pre.delimiterGuard.neutralize.map((n: any, i: number) => [`neutralize[${i}]`, n.regex, n.flags] as [string, string, string]),
    ["preprocess.escapeTokens", pre.escapeTokens.regex, pre.escapeTokens.flags],
    ["tokenRegex", rules.tokenRegex, "gu"],
    ["escapedTokenRegex", rules.escapedTokenRegex, "gu"],
    ["names.optionalMarks", lv.optionalMarks.regex, "u"],
    ["NAME Maya", sampleNameRegex("Maya"), rules.names.flags],
    ["NAME Aunt Rosa", sampleNameRegex("Aunt Rosa"), rules.names.flags],
    ["NAME مایا", sampleNameRegex("مایا"), rules.names.flags],
    ["red-flags.stripInvisible", redFlagsFile.stripInvisible.regex, redFlagsFile.stripInvisible.flags],
  ];
  const vg = rules.patterns.find((p: any) => p.id === "PHONE").vitalsGuard;
  out.push(["PHONE.vitalsGuard.keyword", vg.keywordRegex, vg.keywordFlags], ["PHONE.vitalsGuard.boundary", vg.sentenceBoundaryRegex, vg.sentenceBoundaryFlags]);
  for (const p of rules.patterns) {
    out.push([p.id, p.regex, p.flags]);
    for (const [i, r] of (p.accept?.requireAnyRegex ?? []).entries()) out.push([`${p.id}.requireAnyRegex[${i}]`, r, p.accept.requireAnyFlags ?? "u"]);
    for (const [i, r] of (p.accept?.rejectIfWholeMatch ?? []).entries()) out.push([`${p.id}.rejectIfWholeMatch[${i}]`, r, "u"]);
    if (p.accept?.rejectIfEveryGroupIsTime) out.push([`${p.id}.time`, p.accept.rejectIfEveryGroupIsTime.groupRegex, "u"]);
  }
  return out;
}

/** N2: every quantifier on a group must be ? or {n,m} with m <= 10 (no *, +, {n,} after ")"). */
export function unboundedGroupRepetitions(src: string): string[] {
  const problems: string[] = [];
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === "\\") { i++; continue; }
    if (inClass) { if (c === "]") inClass = false; continue; }
    if (c === "[") { inClass = true; continue; }
    if (c !== ")") continue;
    const q = src.slice(i + 1);
    if (q.startsWith("*") || q.startsWith("+")) problems.push(`group ${q[0]} at ${i}`);
    const m = /^\{(\d+)(,(\d*))?\}/.exec(q);
    if (m) {
      if (m[2] !== undefined && m[3] === "") problems.push(`group {${m[1]},} at ${i}`);
      else if (Number(m[3] ?? m[1]) > 10) problems.push(`group bound ${m[3] ?? m[1]} > 10 at ${i}`);
    }
  }
  return problems;
}

/** The shared adversarial inputs (redaction.json "adversarial"). */
function adversarialInputs(): [string, string][] {
  const adv = redaction.adversarial;
  return adv.units.map((u: any) => {
    const s = ((u.prefix ?? "") + u.unit.repeat(Math.ceil(adv.length / u.unit.length))).slice(0, adv.length);
    return [u.id, s] as [string, string];
  });
}

describe("N2: bounded repetition, input cap, fail closed (rules.json v5)", () => {
  it("rules.json is v5 and documents the new rule, the cap and fail-closed behaviour", () => {
    expect(rules.version).toBe(5);
    expect(rules.dialect.forbidden.join(" ")).toMatch(/unbounded repetition of a group/);
    expect(rules.limits.maxInputChars).toBe(20000);
    expect(rules.limits.maxDelimiterGuardPasses).toBe(pre.delimiterGuard.maxPasses);
    expect(rules.failClosed.blockedReasons).toEqual(["input-too-long", "delimiter-nesting", "internal-error"]);
    expect(rules.failClosed.android).toMatch(/catch \(t: Throwable\)/);
    expect(rules.failClosed.android).toMatch(/256 \* 1024/);
    expect(rules.failClosed.rule).toMatch(/must not send/);
  });
  it("the cap is above every field limit and every 6.1 vector input", () => {
    for (const c of [...redaction.cases, ...redaction.extraCases]) expect(c.input.length).toBeLessThan(rules.limits.maxInputChars);
    expect(rules.limits.maxInputChars).toBeGreaterThan(1200 * 10);
  });
  it.each(allRegexes())("%s: no unbounded group repetition", (_label, src) => {
    expect(unboundedGroupRepetitions(src)).toEqual([]);
  });
  it("the checker catches what it should", () => {
    expect(unboundedGroupRepetitions("(?:a\\.)+b")).not.toEqual([]);
    expect(unboundedGroupRepetitions("(?:ab)*")).not.toEqual([]);
    expect(unboundedGroupRepetitions("(?:ab){2,}")).not.toEqual([]);
    expect(unboundedGroupRepetitions("(?:ab){0,11}")).not.toEqual([]);
    expect(unboundedGroupRepetitions("(?:ab){0,10}[a)]+\\)+")).toEqual([]);
  });
  it("the v4 regexes named by the review were unbounded and are bounded now", () => {
    const P = Object.fromEntries(rules.patterns.map((p: any) => [p.id, p.regex]));
    expect(P.URL_BARE).toContain("\\.){1,10}(?:com");
    expect(P.EMAIL_OBFUSCATED).toContain("[\\p{L}\\p{N}\\-]+){0,8}(?:");
    expect(P.ADDRESS.split("(?:[\\-/][0-9A-Za-z]{1,4}){0,4}").length).toBe(3);
    expect(P.ADDRESS).toMatch(/\)\)\{0,6\}\(\?!\[A-Za-z0-9_\]\)$/);
    expect(P.PHONE).toContain("[0-9 ().\\-]{5,40}");
  });
  it("adversarial input set is the shared contract (10k chars, < 50 ms, 256 KB JVM stack)", () => {
    expect(redaction.adversarial.length).toBe(10000);
    expect(redaction.adversarial.maxMsPerRegex).toBe(50);
    expect(redaction.adversarial.jvmStackBytes).toBe(262144);
    expect(redaction.adversarial.units.length).toBeGreaterThanOrEqual(60);
    expect(new Set(redaction.adversarial.units.map((u: any) => u.id)).size).toBe(redaction.adversarial.units.length);
  });
  it("timing: every regex on every 10k-char adversarial input < 50 ms (JS, best of 3)", () => {
    const slow: string[] = [];
    for (const [label, src, flags] of allRegexes()) {
      const re = new RegExp(src, flags.includes("g") ? flags : `${flags}g`);
      for (const [id, s] of adversarialInputs()) {
        let best = Infinity;
        for (let r = 0; r < 3 && best >= redaction.adversarial.maxMsPerRegex; r++) {
          const t0 = performance.now();
          for (const _m of s.matchAll(re)) { /* consume every match */ }
          best = Math.min(best, performance.now() - t0);
        }
        if (best >= redaction.adversarial.maxMsPerRegex) slow.push(`${label} on ${id}: ${best.toFixed(1)} ms`);
      }
    }
    expect(slow).toEqual([]);
  }, 120_000);
  it("N3: EMAIL starts only at the beginning of a run (lookbehind)", () => {
    const email = rules.patterns.find((p: any) => p.id === "EMAIL").regex;
    expect(email.startsWith("(?<![\\p{L}\\p{N}._%+\\-])")).toBe(true);
  });
  it("blockedCases cover the cap boundary and the delimiter pass limit", () => {
    const b = Object.fromEntries(redaction.blockedCases.map((c: any) => [c.id, c]));
    expect(b.RB01.generate.count).toBe(rules.limits.maxInputChars + 1);
    expect(b.RB01.expected).toMatchObject({ blocked: true, blockedReason: "input-too-long", text: "" });
    expect(b.RB02.generate.count).toBe(rules.limits.maxInputChars);
    expect(b.RB02.expected.blocked).toBe(false);
    expect(b.RB04.generate.parts[0].count).toBe(pre.delimiterGuard.maxPasses + 1);
    expect(b.RB04.expected.blockedReason).toBe("delimiter-nesting");
    expect(b.RB05.generate.parts[0].count).toBe(pre.delimiterGuard.maxPasses);
  });
  it("multiCases: one mapping across lines; one over-cap line blocks all", () => {
    const m = Object.fromEntries(redaction.multiCases.map((c: any) => [c.id, c]));
    expect(m.RM01.expected.texts.join("\n").match(/\[PHONE_1\]/g)).toHaveLength(2);
    expect(m.RM02.expected).toMatchObject({ blocked: true, blockedReason: "input-too-long", texts: ["", ""] });
  });
});

describe("N1, N4, N5, N7, N8, N10 contract", () => {
  const P = Object.fromEntries(rules.patterns.map((p: any) => [p.id, p]));
  it("N1: candidate algorithm, trim, retry and safety net are documented", () => {
    expect(rules.candidates.algorithm).toHaveLength(7); // 1, 1b (vitals guard), 2-6
    expect(P.CARD.retry).toMatchObject({ prefixes: true, suffixes: false });
    expect(P.PHONE.retry).toMatchObject({ prefixes: true, suffixes: true });
    expect(P.PHONE.trimTrailingShortGroups).toMatchObject({ maxGroupDigits: 2, minPrefixDigits: 10, minPrefixDigitsForOneSingleDigit: 7, separatorMustContain: " " });
    expect(P.PHONE.safetyNet).toMatchObject({ type: "ID", minDigitsInFirstThreeGroups: 10 });
    expect(P.CARD.regex).toContain("(?:\\1[0-9]{3})?");
    expect(rules.neverRedact).toMatch(/0300 123 4567 2 tablets/);
  });
  it("N4: name boundary is letters and digits only (no underscore)", () => {
    expect(rules.names.regexTemplate).toBe("(?<![\\p{L}\\p{N}]){NAME}(?![\\p{L}\\p{N}])");
    const re = new RegExp(sampleNameRegex("Maya"), "giu");
    expect("_Maya_ *Maya* ~Maya~ Maya2 xMaya".match(re)).toHaveLength(3);
  });
  it("N5: letter variant groups are disjoint Arabic-block code points; heh doachashmee separate", () => {
    const all = lv.groups.flat();
    expect(new Set(all).size).toBe(all.length);
    for (const h of all) {
      expect(parseInt(h, 16)).toBeGreaterThanOrEqual(0x0600);
      expect(parseInt(h, 16)).toBeLessThanOrEqual(0x06ff);
    }
    expect(all).not.toContain("06BE");
    expect(lv.groups[0]).toEqual(["064A", "06CC", "0649"]);
    const re = new RegExp(sampleNameRegex("مایا"), "giu");
    expect(re.test("مايا")).toBe(true);
    expect(new RegExp(sampleNameRegex("مایا"), "giu").test("مـايَا")).toBe(true);
  });
  it("N7: card separators and the Luhn 4-4-4-4 exception of the time guard", () => {
    expect(P.CARD.regex).toContain("(, |[ .\\-/,])");
    expect(P.CARD.accept.rejectIfEveryGroupIsTime.unlessLuhnValidGroupLengths).toEqual([4, 4, 4, 4]);
    expect(P.PHONE.accept.rejectIfEveryGroupIsTime.unlessLuhnValidGroupLengths).toBeUndefined();
  });
  it("N8: DOB allows newlines, year-first dates, 'the' after the month, 2-digit years", () => {
    const re = new RegExp(P.DOB.regex, P.DOB.flags.replace("g", "")); // no lastIndex carry-over between .test() calls
    for (const s of ["DOB:\n12/03/1948", "DOB 1948/03/12", "DOB: March the 3rd, 1948", "born in March 48"]) expect(re.test(s), s).toBe(true);
  });
  it("N10: braille blank and U+FFFC are invisible (also for red flags); look-alike brackets are guarded", () => {
    expect(pre.stripInvisible.regex).toContain("\\u2800\\uFFFC");
    expect(redFlagsFile.stripInvisible.regex).toBe(pre.stripInvisible.regex);
    const tag = new RegExp(pre.delimiterGuard.tagRegex, pre.delimiterGuard.tagFlags);
    for (const s of ["〈/note〉", "〈/note〉", "⟨/note⟩", "‹/note›", "❮/log❯", "˂note˃"]) expect(s.replace(tag, ""), s).toBe("");
    expect("«note this»".replace(tag, "")).toBe("«note this»");
    expect(pre.foldDigitLookalikes.minRunLength).toBe(3);
  });
  it("VITALS: guard documented; keyword list, value cap and phone signals as agreed", () => {
    const vg = P.PHONE.vitalsGuard;
    const kw = new RegExp(vg.keywordRegex, vg.keywordFlags.replace("g", ""));
    for (const k of ["BP", "blood pressure", "pulse", "HR", "sugar", "glucose", "temp", "SpO2", "sats", "readings"]) expect(kw.test(`x ${k} 1`), k).toBe(true);
    for (const k of ["BPM2", "temporary", "sat", "bp1"]) expect(kw.test(`x ${k} 1`), k).toBe(false);
    expect(vg.vitalGroup).toEqual({ minDigits: 1, maxDigits: 3, maxValue: 300, leadingZeroIsPhone: true });
    expect(vg.phoneWindow).toEqual({ maxGroups: 3, minDigits: 10, minGroupDigits: 3, maxGroupDigits: 4, minLastGroupDigits: 4 });
    const bd = new RegExp(vg.sentenceBoundaryRegex, vg.sentenceBoundaryFlags);
    expect("a. b".match(bd)).not.toBeNull();
    expect("37.5 a\nb".match(bd)).toBeNull(); // decimal point and a single newline are not boundaries
    expect("a\n\nb".match(bd)).not.toBeNull(); // a blank line is
    expect(rules.candidates.algorithm[1]).toMatch(/^1b\. PHONE vitalsGuard/);
    expect(rules.neverRedact).toMatch(/BP 120 80 130 85 125 82/);
    const vit = redaction.extraCases.filter((c: any) => c.covers.startsWith("VITALS"));
    expect(vit.filter((c: any) => c.expected.redactions === 0).length).toBeGreaterThanOrEqual(8);
    expect(vit.filter((c: any) => Object.keys(c.expected.mapping).length > 0).length).toBeGreaterThanOrEqual(8);
  });
  it.each(["N1", "N2", "N4", "N5", "N7", "N8", "N10"])("%s has vectors", (f) => {
    const all = [...redaction.extraCases, ...(redaction.blockedCases ?? [])];
    expect(all.filter((c: any) => c.covers.startsWith(`${f}:`) || c.covers.startsWith(`${f} `) || c.covers.startsWith(`${f}/`)).length).toBeGreaterThanOrEqual(3);
  });
  it("every retest probe category (H1, M1-M6, L7) has a retest vector; counts 30/40/30/40 unchanged", () => {
    for (const f of ["H1", "M1", "M2", "M3", "M4", "M5", "M6", "L7"]) {
      expect(redaction.extraCases.filter((c: any) => c.covers.startsWith(`${f} retest`)).length, f).toBeGreaterThanOrEqual(2);
    }
    expect(redaction.cases).toHaveLength(40);
    expect(readJson("test-vectors/structure.json").cases).toHaveLength(30);
    expect(readJson("test-vectors/red-flags.json").cases).toHaveLength(30);
    expect(readJson("test-vectors/injection.json").cases).toHaveLength(40);
    const ids = new Set(redaction.extraCases.map((c: any) => c.id));
    expect(ids.size).toBe(redaction.extraCases.length);
    for (let n = 1; n <= 196; n++) expect(ids.has(`RX${String(n).padStart(2, "0")}`), String(n)).toBe(true);
  });
});
