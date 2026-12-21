import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { colors, pressedBg } from '../src/theme/index.ts';

// Video 42355 & 42424: baris putih yang ditahan berubah jadi warna latar, kartu seperti hilang.
test('warna tekan beda dari semua permukaan', () => {
  for (const k of ['background', 'card', 'field', 'line']) assert.notEqual(colors.pressed, colors[k], k);
  for (const k of ['mint', 'card', 'field', 'ink']) {
    assert.notEqual(pressedBg(colors[k]), colors[k], k);
    assert.notEqual(pressedBg(colors[k]), colors.background, k);
  }
});

test('tidak ada gaya tekan yang memakai warna latar atau transparan', () => {
  const root = new URL('../src/', import.meta.url);
  const bad = [];
  for (const f of readdirSync(root, { recursive: true }).filter((n) => n.endsWith('.tsx'))) {
    readFileSync(new URL(f, root), 'utf8').split('\n').forEach((l, i) => {
      const direct = /pressed\b[^,\]]*&&\s*\{[^}]*(backgroundColor: colors\.(field|background|card)\b|opacity)/i.test(l);
      const named = /^\s*\w*pressed: \{[^}]*(colors\.(field|background|card)\b|opacity)/i.test(l);
      if (direct || named) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});
