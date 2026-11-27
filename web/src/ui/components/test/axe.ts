/**
 * axe-core check for component tests (WCAG 2.x A/AA + best practice). jsdom has no layout engine,
 * so colour-contrast is reported as "incomplete" rather than violation; contrast is covered by
 * shared/tests/contrast.test.ts. The "region" rule is off because components render outside a page
 * landmark in isolation.
 */
import axe from 'axe-core';
import { expect } from 'vitest';

export async function expectNoAxeViolations(root: Element = document.body): Promise<void> {
  const results = await axe.run(root, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    },
    rules: { region: { enabled: false } },
  });
  const summary = results.violations.map(
    (v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(summary).toEqual([]);
}
