// P1-S1 acceptance: every JSON parses; schemas compile; prompts match guide 6.4; RC defaults (8.5); seed; tokens (9.1-9.4).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import Ajv from "ajv";
import { REPO, SHARED, listJson, normalizeForFlags, readJson, readText } from "./helpers";

const REQUIRED_FILES = [
  "prompts/structure_v1.txt",
  "prompts/handoff_v1.txt",
  "prompts/digest_v1.txt",
  "prompts/label_v1.txt",
  "schemas/care-entry.schema.json",
  "schemas/digest.schema.json",
  "schemas/label.schema.json",
  "redaction/rules.json",
  "safety/red-flags.json",
  "remote-config-defaults.json",
  "demo-seed.json",
  "design-tokens.json",
  "VERSION",
];

describe("6.1 file set", () => {
  it.each(REQUIRED_FILES)("%s exists", (f) => {
    expect(fs.existsSync(path.join(SHARED, f))).toBe(true);
  });
  it("VERSION is a positive integer", () => {
    expect(readText("VERSION")).toMatch(/^[1-9]\d*\n?$/);
  });
});

describe("every JSON file parses", () => {
  const files = listJson();
  it("found the JSON files", () => expect(files.length).toBeGreaterThanOrEqual(13));
  it.each(files)("%s", (f) => {
    expect(() => readJson(f)).not.toThrow();
  });
});

describe("schemas compile (Ajv strict)", () => {
  const ajv = new Ajv({ strict: true, allErrors: true });
  const care = ajv.compile(readJson("schemas/care-entry.schema.json"));
  const digest = ajv.compile(readJson("schemas/digest.schema.json"));
  const label = ajv.compile(readJson("schemas/label.schema.json"));

  it("care-entry accepts a valid entry and rejects bad ones", () => {
    expect(care({ items: [{ kind: "med", text: "Metformin", value: "500 mg" }], followUps: [], mentionsUrgentSymptom: false })).toBe(true);
    expect(care({ items: [{ kind: "dose", text: "x", value: "" }], followUps: [], mentionsUrgentSymptom: false })).toBe(false);
    expect(care({ items: Array(9).fill({ kind: "note", text: "x", value: "" }), followUps: [], mentionsUrgentSymptom: false })).toBe(false);
    expect(care({ items: [], followUps: ["a", "b", "c", "d", "e"], mentionsUrgentSymptom: false })).toBe(false);
    expect(care({ items: [], followUps: [] })).toBe(false);
  });
  it("care-entry matches guide 6.3 shape exactly", () => {
    const s = readJson("schemas/care-entry.schema.json");
    expect(s.required).toEqual(["items", "followUps", "mentionsUrgentSymptom"]);
    expect(s.properties.items.maxItems).toBe(8);
    expect(s.properties.items.items.properties.kind.enum).toEqual(["med", "symptom", "meal", "mood", "vitals", "activity", "note"]);
    expect(s.properties.items.items.required).toEqual(["kind", "text", "value"]);
    expect(s.properties.followUps.maxItems).toBe(4);
  });
  it("digest schema", () => {
    expect(digest({ summary: "s", patterns: [], doctorQuestions: [] })).toBe(true);
    expect(digest({ summary: "s", patterns: Array(6).fill("p"), doctorQuestions: [] })).toBe(false);
    expect(digest({ summary: "s", patterns: [], doctorQuestions: Array(9).fill("q") })).toBe(false);
  });
  it("label schema", () => {
    expect(label({ medicineName: "", strength: "", directions: "", warnings: [], plainLanguage: "I couldn't read this clearly." })).toBe(true);
    expect(label({ medicineName: "", strength: "", directions: "", warnings: Array(6).fill("w"), plainLanguage: "" })).toBe(false);
  });
});

describe("prompts match guide 6.4", () => {
  const fixture = readText("tests/fixtures/guide-6.4.txt");

  // The guide holds the owner's personal context, so it stays on the owner's laptop and is not in the
  // public repository (CI). Where it is present, the fixture must still match it word for word.
  const guidePath = path.join(REPO, "docs", "MASTER_GUIDE.txt");
  it.skipIf(!fs.existsSync(guidePath))("fixture is a verbatim copy of MASTER_GUIDE.txt 6.4", () => {
    const guide = fs.readFileSync(guidePath, "latin1").replace(/\r\n/g, "\n");
    expect(guide.includes(fixture.replace(/\n$/, ""))).toBe(true);
  });

  // Documented PDF artefact fixes: (1) drop the 2-space code-block indent; (2) drop form feeds and blank lines;
  // (3) join the one hanging-indent continuation line ("     seizure, ...") onto the previous bullet.
  function fromFixture(): Record<string, string> {
    const lines = fixture.replace(/\f/g, "").split("\n");
    const blocks: Record<string, string[]> = {};
    let cur: string | null = null;
    for (const raw of lines) {
      const m = raw.match(/^ {2}(structure_v1|handoff_v1|digest_v1|label_v1) \(system\):$/);
      if (m) { cur = m[1]!; blocks[cur] = []; continue; }
      if (raw.startsWith("  user template:")) { cur = "structure_user_v1"; blocks[cur] = [raw.replace(/^ {2}user template: /, "")]; continue; }
      if (!cur || raw.trim() === "") continue;
      if (/^ {5}\S/.test(raw)) { const b = blocks[cur]!; b[b.length - 1] += " " + raw.trim(); continue; }
      blocks[cur]!.push(raw.replace(/^ {2}/, ""));
    }
    return Object.fromEntries(Object.entries(blocks).map(([k, v]) => [k, v.join("\n")]));
  }
  const expected = fromFixture();

  it.each(["structure_v1", "handoff_v1", "digest_v1", "label_v1", "structure_user_v1"])("%s.txt equals the guide text", (name) => {
    const file = readText(`prompts/${name}.txt`);
    expect(file).not.toMatch(/\r/);
    expect(file.endsWith("\n")).toBe(false);
    expect(file).toBe(expected[name]);
  });
});

describe("remote-config-defaults.json has every 8.5 key", () => {
  const rc = readJson<Record<string, unknown>>("remote-config-defaults.json");
  const expectedDefaults: Record<string, unknown> = {
    cr_model_fast: "gemini-3.5-flash-lite",
    cr_model_smart: "gemini-3.5-flash-lite",
    cr_max_tokens_structure: 400,
    cr_max_tokens_handoff: 300,
    cr_max_tokens_digest: 800,
    cr_max_tokens_label: 400,
    cr_feature_scan: true,
    cr_feature_digest: true,
    cr_note_max_chars: 1200,
    cr_min_app_version: 1,
  };
  it.each(Object.entries(expectedDefaults))("%s = %s", (k, v) => expect(rc[k]).toBe(v));
  it.each([
    ["cr_prompt_structure", "structure_v1"],
    ["cr_prompt_handoff", "handoff_v1"],
    ["cr_prompt_digest", "digest_v1"],
    ["cr_prompt_label", "label_v1"],
  ])("%s equals prompts/%s.txt", (k, f) => expect(rc[k]).toBe(readText(`prompts/${f}.txt`)));
  it("has no keys beyond 8.5", () => expect(Object.keys(rc).sort()).toEqual([...Object.keys(expectedDefaults), "cr_prompt_structure", "cr_prompt_handoff", "cr_prompt_digest", "cr_prompt_label"].sort()));
});

describe("demo-seed.json (5.2 F5)", () => {
  const seed = readJson("demo-seed.json");
  const ajv = new Ajv({ strict: true });
  const care = ajv.compile(readJson("schemas/care-entry.schema.json"));
  const phrases: string[] = readJson("safety/red-flags.json").phrases;
  const NAMES = ["Grandpa Joe", "Maya", "Leo", "Aunt Rosa"];

  it("18 entries over 3 days", () => {
    expect(seed.entries).toHaveLength(18);
    const mins = seed.entries.map((e: any) => e.minutesAgo);
    for (const m of mins) { expect(Number.isInteger(m)).toBe(true); expect(m).toBeGreaterThanOrEqual(1); }
    expect(Math.max(...mins)).toBeLessThanOrEqual(3 * 24 * 60);
    expect(Math.max(...mins) - Math.min(...mins)).toBeGreaterThan(2 * 24 * 60);
  });
  it("every entry has a fixed day (0-3) and local clock time HH:MM, in time order (m1, 30 Nov)", () => {
    const keys = seed.entries.map((e: any) => {
      expect(Number.isInteger(e.daysAgo)).toBe(true);
      expect(e.daysAgo).toBeGreaterThanOrEqual(0);
      expect(e.daysAgo).toBeLessThanOrEqual(3);
      expect(e.at).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
      return [-e.daysAgo, e.at] as const;
    });
    expect(seed.entries.some((e: any) => e.daysAgo === 0)).toBe(true);
    expect(new Set(keys.map((k: readonly [number, string]) => k.join(" "))).size).toBe(keys.length);
  });
  it("names only Grandpa Joe / Maya / Leo / Aunt Rosa", () => {
    expect(seed.circle.recipientAlias).toBe("Grandpa Joe");
    expect(seed.circle.demo).toBe(true);
    expect(seed.members).toEqual(["Maya", "Leo", "Aunt Rosa"]);
    for (const e of seed.entries) expect(seed.members).toContain(e.authorName);
    // every capitalised word that is not the first word of a phrase must be an allowed name or a known non-name word
    const allowedWords = new Set([...NAMES.flatMap((n) => n.split(" ")), "GP", "Friday"]);
    const phrasesText: string[] = seed.entries.flatMap((e: any) => [...e.items.map((i: any) => i.text), ...e.followUps]);
    const suspicious = phrasesText
      .flatMap((p) => p.split(/[\s,:;]+/).slice(1))
      .filter((w) => /^[A-Z]/.test(w) && !allowedWords.has(w));
    expect(suspicious).toEqual([]);
  });
  it("every entry is source seed and schema-valid", () => {
    for (const e of seed.entries) {
      expect(e.source).toBe("seed");
      expect(e.modelVersion).toBe("");
      expect(e.edited).toBe(false);
      expect(care({ items: e.items, followUps: e.followUps, mentionsUrgentSymptom: e.redFlag })).toBe(true);
      expect(e.items.length).toBeGreaterThanOrEqual(1);
      for (const i of e.items) expect(i.text.length).toBeLessThanOrEqual(120);
    }
  });
  it("has follow-ups and a red-flag entry consistent with red-flags.json", () => {
    expect(seed.entries.some((e: any) => e.followUps.length > 0)).toBe(true);
    expect(seed.entries.some((e: any) => e.redFlag)).toBe(true);
    for (const e of seed.entries) {
      const t = " " + normalizeForFlags([...e.items.map((i: any) => i.text), ...e.followUps].join(" ")) + " ";
      const hit = phrases.some((p) => t.includes(" " + normalizeForFlags(p) + " "));
      expect(hit).toBe(e.redFlag);
    }
  });
});

describe("red-flags.json phrase list (6.7)", () => {
  it("contains exactly the guide phrases", () => {
    expect(readJson("safety/red-flags.json").phrases).toEqual([
      "chest pain", "chest pressure", "can't breathe", "cannot breathe", "can not breathe", "trouble breathing",
      "short of breath", "not breathing", "unconscious", "unresponsive", "fainted", "passed out", "seizure",
      "had a fit", "stroke", "face drooping", "slurred speech", "arm weakness", "severe bleeding", "bleeding heavily",
      "overdose", "took too many", "suicidal", "wants to die", "kill myself", "choking", "blue lips",
    ]);
  });
});

describe("redaction rules.json regexes compile in JS", () => {
  const rules = readJson("redaction/rules.json");
  it.each(rules.patterns.map((p: any) => [p.id, p]))("%s", (_id, p: any) => {
    expect(() => new RegExp(p.regex, p.flags)).not.toThrow();
  });
  it("pipeline covers every pattern id once plus NAMES", () => {
    expect([...rules.pipeline].sort()).toEqual(["NAMES", ...rules.patterns.map((p: any) => p.id)].sort());
  });
});

describe("design-tokens.json (9.1-9.4)", () => {
  const t = readJson("design-tokens.json");
  // 9.1 colour tokens plus `highlight` (decorative marigold), added in the 29 Nov redesign.
  const NAMES = ["bg", "surface", "surface2", "line", "ink", "ink2", "primary", "onPrimary", "primarySoft", "cloud", "cloudSoft", "accent", "accentSoft", "danger", "dangerSoft", "neutralChip", "neutralChipText", "highlight"];
  it.each(["light", "dark"])("%s has all colour tokens as #RRGGBB", (mode) => {
    expect(Object.keys(t.color[mode]).sort()).toEqual([...NAMES].sort());
    for (const v of Object.values(t.color[mode])) expect(v).toMatch(/^#[0-9A-F]{6}$/);
  });
  it("spot-check the 'Sky & Navy' values (owner redesign v2, 29 Nov; docs/DESIGN.md)", () => {
    expect(t.color.light.bg).toBe("#F3F6FA");
    expect(t.color.light.primary).toBe("#1D3A6B");
    expect(t.color.dark.primary).toBe("#A9C3F5");
    expect(t.color.dark.neutralChipText).toBe("#A8B6CF");
    expect(t.kind.mood).toMatchObject({ light: "#7A4FB0", dark: "#C9B0F0" });
    expect(t.kind.activity).toMatchObject({ light: "#2F7A4A", dark: "#8FD19E" });
  });
  it("kinds, type roles, spacing, radius, motion", () => {
    expect(Object.keys(t.kind)).toEqual(["med", "symptom", "meal", "mood", "vitals", "activity", "note"]);
    expect(Object.keys(t.typography.web.roles)).toEqual(["display", "title", "section", "body", "small", "chip"]);
    expect(Object.keys(t.typography.android.roles)).toEqual(["display", "title", "section", "body", "small", "chip"]);
    expect(t.spacing.scale).toEqual([4, 8, 12, 16, 20, 24, 32, 40, 56]);
    expect(t.radius).toEqual({ chip: 999, button: 999, input: 18, card: 24, sheet: 28 });
    expect(t.motion.screenTransition.web.durationMs).toBe(200);
    expect(t.motion.redFlagBanner.slideDownMs).toBe(240);
    expect(t.motion.button).toMatchObject({ pressScale: 0.98, pressMs: 90, disabledOpacity: 0.4 });
  });
});
