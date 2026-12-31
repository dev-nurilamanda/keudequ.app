import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countMessage, groupStatus, makeCheck, readRecon } from '../src/lib/reconcile.ts';

const at = (d, h = 10) => new Date(2027, 0, d, h).getTime();

test('selisih = asli − catatan; stok pecahan tidak berekor', () => {
  assert.deepEqual(makeCheck(996_000, 1_000_000, 1), { at: 1, real: 996_000, diff: -4000 });
  assert.equal(makeCheck(0.3, 0.1, 1).diff, 0.2);
  assert.ok(Object.is(makeCheck(5, 5, 1).diff, 0));
});

test('status: belum, cocok, dan selisih lama tetap tampil sampai dicocokkan lagi', () => {
  const day = '2027-01-05';
  const ok = { a: makeCheck(10, 10, at(5)), b: makeCheck(20, 20, at(5)) };
  assert.equal(groupStatus([], ok, day).state, 'none');
  assert.equal(groupStatus(['a', 'b'], {}, day).state, 'todo');
  assert.equal(groupStatus(['a', 'b'], ok, day).state, 'ok');
  assert.equal(groupStatus(['a', 'b', 'c'], ok, day).state, 'todo');
  // Kemarin cocok = hari ini belum; kemarin selisih = masih selisih.
  assert.equal(groupStatus(['a', 'b'], ok, '2027-01-06').state, 'todo');
  const late = groupStatus(['a', 'b'], { ...ok, b: makeCheck(16, 20, at(4)) }, '2027-01-06');
  assert.deepEqual([late.state, late.diffs, late.checked, late.last], ['diff', [-4], 0, at(5)]);
  // Dompet terhapus tidak ikut.
  assert.equal(groupStatus(['a'], { ...ok, b: makeCheck(1, 9, at(5)) }, day).state, 'ok');
});

test('persediaan dicicil dalam satu bulan', () => {
  const p = { a: makeCheck(1, 1, at(2)), b: makeCheck(2, 2, at(20)) };
  assert.equal(groupStatus(['a', 'b'], p, '2027-01').state, 'ok');
  assert.equal(groupStatus(['a', 'b'], p, '2027-02').state, 'todo');
});

test('data lama atau rusak dibaca kosong', () => {
  assert.deepEqual(readRecon(undefined), { w: {}, p: {} });
  assert.deepEqual(readRecon({ w: { a: { at: 1, real: 'x', diff: 0 }, b: null, c: { at: 1, real: 2, diff: 0 } }, p: 3 }), { w: { c: { at: 1, real: 2, diff: 0 } }, p: {} });
});

test('pesan hitung laci: hitungan ini dulu, total hari ini hanya bila berbeda', () => {
  const pas = countMessage(0, 0);
  assert.equal(pas.title, 'Hitungan ini pas');
  assert.doesNotMatch(pas.text, /Total/);
  const sisa = countMessage(0, -11000);
  assert.equal(sisa.title, 'Hitungan ini pas');
  assert.match(sisa.text, /masih kurang Rp11\.000, dari hitungan sebelumnya/);
  const satu = countMessage(-5000, -5000);
  assert.equal(satu.title, 'Hitungan ini kurang Rp5.000');
  assert.doesNotMatch(satu.text, /Total/);
  const dua = countMessage(-5000, -16000);
  assert.equal(dua.title, 'Hitungan ini kurang Rp5.000');
  assert.match(dua.text, /jadi kurang Rp16\.000/);
  // Dulu diam: selisih baru menutup selisih lama.
  const tutup = countMessage(11000, 0);
  assert.equal(tutup.title, 'Hitungan ini lebih Rp11.000');
  assert.match(tutup.text, /jadi nol/);
});
