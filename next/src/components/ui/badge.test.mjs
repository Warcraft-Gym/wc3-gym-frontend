import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

function tsxFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsxFiles(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : [],
  );
}

// The stone fill is light in dark, so a status ink on it drops to 1:1
const INK = /(?<![\w-])text-(?:primary|secondary|success|info|warning|error|win|loss)\b/;

test('a stone badge keeps its own ink; a status badge takes toneClass', () => {
  for (const file of tsxFiles(SRC)) {
    // A badge's tag runs to its text, so a `>` inside an expression does not end it
    for (const [tag] of readFileSync(file, 'utf8').matchAll(/<Badge\b(?:=>|\s>=?\s|[^>])*>/g)) {
      const ink = tag.includes('variant="secondary"') && tag.match(INK);
      assert.ok(!ink, `"${ink?.[0]}" on a secondary Badge in ${file}: use toneClass`);
    }
  }
});
