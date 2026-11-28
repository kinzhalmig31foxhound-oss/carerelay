// P1-S4: automated WCAG 2.2 contrast check for shared/design-tokens.json (MASTER_GUIDE 9.1).
// Text/background pairs >= 4.5:1 (SC 1.4.3); UI component / icon pairs >= 3:1 (SC 1.4.11). Light and dark.
// Each test title shows the measured ratio (run with --reporter=verbose to list them).
import { describe, expect, it } from "vitest";
import { readJson } from "./helpers";

type Mode = "light" | "dark";
type Pair = [fg: string, bg: string, use: string];
const t = readJson("design-tokens.json");
const MODES: Mode[] = ["light", "dark"];

/** WCAG 2.x relative luminance of #RRGGBB. */
function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = ch.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ["bg", "surface", "surface2"];
const SOFT_BGS = ["primarySoft", "cloudSoft", "accentSoft", "dangerSoft", "neutralChip"];
const on = (fg: string, bgs: string[], use: string): Pair[] => bgs.map((bg) => [fg, bg, use]);

/** Text pairs, >= 4.5:1. */
const TEXT_PAIRS: Pair[] = [
  ...on("ink", [...SURFACES, ...SOFT_BGS], "primary text"),
  ...on("ink2", [...SURFACES, ...SOFT_BGS], "secondary text"),
  ...on("primary", [...SURFACES, "primarySoft"], "links, 'On this device' chip text"),
  ...on("onPrimary", ["primary"], "text on primary buttons"),
  ...on("cloud", [...SURFACES, "cloudSoft"], "'Google Cloud' chip text"),
  ...on("accent", [...SURFACES, "accentSoft"], "follow-up / attention text"),
  ...on("danger", [...SURFACES, "dangerSoft"], "red-flag banner text"),
  ...on("neutralChipText", ["neutralChip"], "'No AI' chip text"),
];

/** UI component / icon pairs, >= 3:1. Kind colours are icons (always shown with a text label). */
const UI_PAIRS: Pair[] = [
  ...on("primary", SURFACES, "primary button fill, focus ring"),
  ...on("danger", ["dangerSoft", ...SURFACES], "red-flag banner border"),
  ...on("cloud", ["cloudSoft"], "cloud chip icon"),
  ...on("primary", ["primarySoft"], "on-device chip icon"),
  ...on("accent", ["accentSoft"], "follow-up icon"),
  ...Object.keys(t.kind).flatMap((k) => on(`kind.${k}`, SURFACES, "kind icon")),
];

/**
 * Not checked: `line` is only for decorative dividers and the relay thread, `highlight` only for
 * decorative marigold accents (never text, never the only signal), so SC 1.4.11 does not apply.
 */
const EXCLUDED = ["line", "highlight"];

function color(mode: Mode, name: string): string {
  const v = name.startsWith("kind.") ? t.kind[name.slice(5)]?.[mode] : t.color[mode][name];
  if (typeof v !== "string") throw new Error(`unknown token ${name}`);
  return v;
}

describe.each(MODES)("contrast %s", (mode) => {
  const ratio = (fg: string, bg: string) => contrast(color(mode, fg), color(mode, bg));
  const rows = (pairs: Pair[]) => pairs.map(([fg, bg, use]) => [`${fg} on ${bg}`, ratio(fg, bg).toFixed(2), fg, bg, use] as const);

  it.each(rows(TEXT_PAIRS))("text %s = %s:1 (min 4.5) - %s %s %s", (label, _r, fg, bg) => {
    expect(ratio(fg, bg), `${mode} ${label}`).toBeGreaterThanOrEqual(4.5);
  });
  it.each(rows(UI_PAIRS))("ui %s = %s:1 (min 3) - %s %s %s", (label, _r, fg, bg) => {
    expect(ratio(fg, bg), `${mode} ${label}`).toBeGreaterThanOrEqual(3);
  });
});

describe("token consistency", () => {
  it("every colour token except the excluded decorative ones is covered by a pair", () => {
    const used = new Set([...TEXT_PAIRS, ...UI_PAIRS].flatMap(([fg, bg]) => [fg, bg]));
    const missing = Object.keys(t.color.light).filter((n) => !used.has(n) && !EXCLUDED.includes(n));
    expect(missing).toEqual([]);
  });
  it("kind colours with colorRef equal the referenced colour in both modes", () => {
    for (const [k, spec] of Object.entries<any>(t.kind)) {
      if (!spec.colorRef) continue;
      for (const mode of MODES) expect(spec[mode], `kind.${k}.${mode}`).toBe(t.color[mode][spec.colorRef]);
    }
  });
  it("WCAG reference values: black/white = 21, same colour = 1", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#777777")).toBe(1);
  });
});
