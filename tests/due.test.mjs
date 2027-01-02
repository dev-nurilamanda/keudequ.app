import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysUntil, dueText, firstDue, monthWeeks, readDue } from '../src/lib/due.ts';

test('jatuh tempo: jarak hari dalam kata', () => {
  assert.equal(dueText('2027-01-05', '2027-01-05'), 'hari ini');
  assert.equal(dueText('2027-01-05', '2027-01-06'), 'besok');
  assert.equal(dueText('2027-01-05', '2027-01-13'), '8 hari lagi');
  assert.equal(dueText('2027-01-05', '2027-01-04'), 'lewat 1 hari');
  // Lewat akhir tahun, dan lewat 26 Des 2026 saat batas hari pembukuan berubah.
  assert.equal(daysUntil('2026-12-25', '2026-12-26'), 1);
  assert.equal(daysUntil('2026-12-31', '2027-01-01'), 1);
});

test('kalender: Senin dulu, hari dan tanggalnya cocok', () => {
  const jan = monthWeeks('2027-01'); // 1 Januari 2027 = Jumat
  assert.deepEqual(jan[0], ['', '', '', '', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(jan.flat().filter(Boolean).length, 31);
  assert.equal(jan.at(-1)[6], '2027-01-31');
  for (const m of ['2026-12', '2027-02', '2028-02', '2027-08']) {
    const weeks = monthWeeks(m);
    for (const w of weeks) {
      assert.equal(w.length, 7);
      w.forEach((d, i) => d && assert.equal((new Date(`${d}T12:00:00`).getDay() + 6) % 7, i));
    }
  }
  assert.equal(monthWeeks('2028-02').flat().filter(Boolean).length, 29);
});

test('jatuh tempo: hanya tanggal utuh, yang paling dulu ditagih di depan', () => {
  assert.equal(readDue('2027-01-13'), '2027-01-13');
  for (const x of [undefined, null, '', 'Rabu', 13, '2027-1-3']) assert.equal(readDue(x), undefined);
  assert.equal(firstDue([undefined, '2027-02-01', '2027-01-13']), '2027-01-13');
  assert.equal(firstDue([undefined]), undefined);
});
