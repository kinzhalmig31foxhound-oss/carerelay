/**
 * Parses handoff plain text (F3: "Since last shift:", "Watch for:", "To do:" with "- " bullets,
 * optionally led by the "Made without AI" label) into sections for display. Pure. The result is
 * rendered as React text only; null means "show the plain text as it is".
 */
export type HandoffSectionKey = 'since' | 'watch' | 'todo';

export interface HandoffSection {
  key: HandoffSectionKey;
  items: string[];
}

export interface ParsedHandoff {
  /** "Made without AI" (6.8) when the text starts with it. */
  label: string | null;
  sections: HandoffSection[];
}

const ORDER: readonly HandoffSectionKey[] = ['since', 'watch', 'todo'];
const LABEL = /^made without ai\.?$/i;
// Heading, optionally wrapped in markdown markers, optionally followed by inline content.
const HEADING = /^[#>*_\s]*(since last shift|watch for|to ?do)[*_\s]*(:?)[*_\s]*(.*)$/i;
const BULLET = /^(?:[-*•‣–]|\d{1,2}[.)])\s+/;
const NOTHING = /^nothing noted\.?$/i;

function keyOf(heading: string): HandoffSectionKey {
  const h = heading.toLowerCase();
  if (h.startsWith('since')) return 'since';
  if (h.startsWith('watch')) return 'watch';
  return 'todo';
}

function headingOf(line: string): { key: HandoffSectionKey; rest: string } | null {
  const m = HEADING.exec(line);
  if (!m) return null;
  const [, heading = '', colon = '', rest = ''] = m;
  // "Watch for dizziness" (no colon) is a sentence, not a heading.
  if (rest !== '' && colon === '') return null;
  return { key: keyOf(heading), rest: rest.trim() };
}

function itemOf(line: string): string {
  return line.replace(BULLET, '').trim();
}

/** null when the text does not have exactly the three headings, in order, with nothing before them. */
export function parseHandoffText(text: string): ParsedHandoff | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');
  let label: string | null = null;
  if (lines[0] !== undefined && LABEL.test(lines[0])) {
    label = lines[0].replace(/\.$/, '');
    lines.shift();
  }
  const sections: HandoffSection[] = [];
  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) {
      if (sections.some((s) => s.key === heading.key)) return null;
      const section: HandoffSection = { key: heading.key, items: [] };
      if (heading.rest !== '' && !NOTHING.test(heading.rest)) section.items.push(heading.rest);
      sections.push(section);
      continue;
    }
    const current = sections[sections.length - 1];
    if (!current) return null;
    const item = itemOf(line);
    if (item !== '' && !NOTHING.test(item)) current.items.push(item);
  }
  if (sections.length !== ORDER.length) return null;
  if (sections.some((s, i) => s.key !== ORDER[i])) return null;
  return { label, sections };
}
