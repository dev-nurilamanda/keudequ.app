import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { AVATARS, readAvatar } from '../src/lib/avatars.ts';

test('avatar: pilihan tersimpan dibaca, yang tidak dikenal kembali ke foto Google', () => {
  assert.equal(readAvatar('kucing'), 'kucing');
  for (const raw of [undefined, null, '', 'naga', 5]) assert.equal(readAvatar(raw), '');
});

test('avatar: setiap pilihan punya gambar di dalam aplikasi', () => {
  for (const a of AVATARS) assert.ok(existsSync(new URL(`../assets/avatars/${a}.png`, import.meta.url)), a);
});
