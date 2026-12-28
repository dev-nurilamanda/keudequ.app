import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { TAP_SLOP, isTap } from '../src/lib/tap.ts';

test('jari diam atau goyang sedikit = ketukan; bergeser = bukan', () => {
  const a = { x: 100, y: 200 };
  assert.equal(isTap(a, a), true);
  assert.equal(isTap(a, { x: 104, y: 196 }), true);
  assert.equal(isTap(a, { x: 100 + TAP_SLOP + 1, y: 200 }), false);
  assert.equal(isTap(a, { x: 92, y: 208 }), false); // miring: 11,3
});

test('tanpa titik sentuh (TalkBack) tetap dihitung ketukan', () => {
  assert.equal(isTap(null, { x: 1, y: 1 }), true);
  assert.equal(isTap({ x: 1, y: 1 }, null), true);
});

test('semua layar memakai Pressable yang menahan geseran', () => {
  const files = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.tsx') && !f.endsWith('components/Pressable.tsx'));
  for (const f of files) {
    const s = readFileSync(`src/${f}`, 'utf8');
    for (const m of s.matchAll(/import\s*\{([^}]*)\}\s*from 'react-native';/g)) assert.doesNotMatch(m[1], /\bPressable\b/, f);
  }
});
