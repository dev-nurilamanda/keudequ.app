import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_CODE, nextCode, withCodes } from '../src/lib/accountCodes.ts';
import { journalRows } from '../src/lib/journalSheet.ts';

const W = (id, kind, code, extra = {}) => ({ id, name: id, kind, order: 0, code, ...extra });

test('nomor dompet lama mengikuti kelompok jenis dan urutan daftar', () => {
  const list = withCodes([W('cash', 'cash'), W('bsi', 'bank'), W('dana', 'ewallet'), W('dg', 'server'), W('gopay', 'ewallet'), W('wk', 'server'), W('rak', 'goods')]);
  assert.deepEqual(list.map((w) => w.code), [1101, 1201, 1301, 1401, 1302, 1402, 1601]);
});

test('nomor yang sudah ada tidak pernah digeser; dompet nonaktif tetap memegang nomornya', () => {
  const saved = [W('gopay', 'ewallet', 1302), W('baru', 'ewallet'), W('lama', 'bank', 1201, { active: false })];
  assert.deepEqual(withCodes(saved).map((w) => w.code), [1302, 1301, 1201]);
  assert.equal(nextCode('bank', saved), 1202);
  assert.equal(saved[1].code, undefined, 'daftar asli tidak diubah');
});

test('dompet baru sebelum nomor lama tersimpan: nomor lama tetap sama', () => {
  const old = [W('bsi', 'bank'), W('dana', 'ewallet')];
  const added = W('sea', 'bank', nextCode('bank', withCodes(old)));
  assert.deepEqual(withCodes([...old, added]).map((w) => w.code), [1201, 1301, 1202]);
});

test('nomor akun bukan dompet tidak ada yang kembar', () => {
  const all = Object.values(ACCOUNT_CODE);
  assert.equal(new Set(all).size, all.length);
});

test('akun Persediaan tanpa dompet memakai nomor dompet Persediaan bila ada', () => {
  const j = { id: 'j', day: '2026-12-21', at: 1, kind: 'sale', note: '', wallets: [], lines: [{ acc: 'cogs', amt: 5 }, { acc: 'stock', amt: -5 }] };
  const code = (ws) => journalRows(j.day, [j], ws, []).find((r) => r.account === 'Persediaan').code;
  assert.equal(code([]), 1600);
  assert.equal(code([W('rak', 'goods', 1601, { name: 'Persediaan' })]), 1601);
});
