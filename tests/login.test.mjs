import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LOGIN_HTML } from '../src/screens/loginHtml.ts';

const html = readFileSync(new URL('../assets/login/login.html', import.meta.url), 'utf8');

test('loginHtml.ts sama dengan assets/login/login.html (jalankan scripts/build-login-html.mjs)', () => {
  assert.equal(LOGIN_HTML, html);
});

test('halaman login tersambung ke aplikasi & bersih dari sisa pratinjau', () => {
  for (const hook of ["post('login')", 'window.__result', 'window.__legal', 'window.__SA', "post('theme:mint')"]) {
    assert.ok(html.includes(hook), `tidak ada ${hook}`);
  }
  assert.ok(!html.includes('class="preview"'), 'tombol pratinjau masih ada');
  assert.ok(!html.includes('setTimeout(done, 2600'), 'login palsu (contoh) masih ada');
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html), 'halaman login tidak boleh memuat apa pun dari internet');
});
