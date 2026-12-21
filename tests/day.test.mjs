import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarKey, dayKey, dayRange, fromDayKey, shiftDay, startOfDay } from '../src/lib/day.ts';

// Keputusan Nuril 21 Des: kios tutup ±01.00 → hari usaha 04.00 s.d. 03.59 besoknya.
test('hari usaha: jam 00.00–03.59 masih masuk hari sebelumnya', () => {
  assert.equal(dayKey(new Date(2026, 11, 22, 0, 30)), '2026-12-21');
  assert.equal(dayKey(new Date(2026, 11, 22, 1, 0)), '2026-12-21');
  assert.equal(dayKey(new Date(2026, 11, 22, 3, 59, 59)), '2026-12-21');
  assert.equal(dayKey(new Date(2026, 11, 22, 4, 0)), '2026-12-22');
  assert.equal(dayKey(new Date(2026, 11, 21, 23, 59)), '2026-12-21');
});

test('hari usaha: melewati pergantian bulan dan tahun', () => {
  assert.equal(dayKey(new Date(2027, 0, 1, 2)), '2026-12-31');
  assert.equal(dayKey(new Date(2027, 2, 1, 3)), '2027-02-28');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2027-03-01', -1), '2027-02-28');
});

test('rentang hari usaha 04.00 → 04.00 dan kalender biasa', () => {
  assert.deepEqual(dayRange('2026-12-21'), {
    from: new Date(2026, 11, 21, 4).getTime(),
    to: new Date(2026, 11, 22, 4).getTime(),
  });
  assert.equal(fromDayKey('2026-12-21').getHours(), 4);
  assert.equal(startOfDay(new Date(2026, 11, 22, 1)), new Date(2026, 11, 21, 4).getTime());
  // Tanggal dari kalender Android dipakai apa adanya, berapa pun jamnya.
  assert.equal(calendarKey(new Date(2026, 11, 22, 1)), '2026-12-22');
});
