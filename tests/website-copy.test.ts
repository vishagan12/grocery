import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

test('website copy and text assets contain no emoji', () => {
  const emoji = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\uFE0F\u20E3]/u;
  const textFile = /\.(?:tsx?|jsx?|html|css|json|svg)$/i;
  const violations: string[] = [];

  for (const root of ['src', 'public']) {
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !textFile.test(entry.name)) continue;
      const file = join(entry.parentPath, entry.name);
      const source = readFileSync(file, 'utf8');
      for (const [index, line] of source.split('\n').entries()) {
        // The footer's plain copyright sign is typography.
        if (emoji.test(line.replaceAll('\u00A9', ''))) violations.push(file + ':' + (index + 1));
      }
    }
  }

  assert.deepEqual(violations, []);
});
