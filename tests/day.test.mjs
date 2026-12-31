import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backAt, calendarKey, closeDay, dayKey, dayRange, fromDayKey, shiftDay, startOfDay } from '../src/lib/day.ts';

const at = (...a) => new Date(2026, 11, ...a);

// Keputusan Nuril 25 Des: hari berganti 00.00, sama dengan aplikasi server, bank, dan e-wallet.
test('hari baru: berganti jam 00.00', () => {
  assert.equal(dayKey(at(26, 0, 0)), '2026-12-26');
  assert.equal(dayKey(at(27, 1, 19)), '2026-12-27');
  assert.equal(dayKey(at(27, 23, 59, 59)), '2026-12-27');
  assert.equal(dayKey(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
  assert.deepEqual(dayRange('2026-12-27'), { from: at(27).getTime(), to: at(28).getTime() });
  assert.equal(startOfDay(at(27, 1)), at(27).getTime());
});

test('hari lama tetap 04.00–03.59: catatan yang sudah tersimpan tidak pindah hari', () => {
  assert.equal(dayKey(at(22, 0, 30)), '2026-12-21');
  assert.equal(dayKey(at(25, 1, 19)), '2026-12-24');
  assert.equal(dayKey(at(25, 4, 0)), '2026-12-25');
  assert.deepEqual(dayRange('2026-12-21'), { from: at(21, 4).getTime(), to: at(22, 4).getTime() });
});

test('hari peralihan 25 Des: 04.00–23.59, tidak ada jam yang hilang atau terhitung dua kali', () => {
  assert.deepEqual(dayRange('2026-12-25'), { from: at(25, 4).getTime(), to: at(26).getTime() });
  for (let t = at(23).getTime(); t < at(29).getTime(); t += 30 * 60_000) {
    const { from, to } = dayRange(dayKey(new Date(t)));
    assert.ok(t >= from && t < to, new Date(t).toString());
  }
  for (const d of ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']) assert.equal(dayRange(d).to, dayRange(shiftDay(d, 1)).from);
});

test('geser hari dan tanggal kalender', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2027-03-01', -1), '2027-02-28');
  assert.equal(calendarKey(at(25, 1)), '2026-12-25', 'kejadian lama tetap ditulis dengan tanggal aslinya');
  assert.equal(calendarKey(fromDayKey('2026-12-21')), '2026-12-21');
});

test('tutup kasir sampai 01.00; transaksi tetap berganti hari 00.00', () => {
  assert.equal(closeDay(new Date(2027, 0, 1, 0, 59, 59)), '2026-12-31');
  assert.equal(closeDay(new Date(2027, 0, 1, 1, 0)), '2027-01-01');
  assert.equal(closeDay(new Date(2027, 0, 1, 23, 59)), '2027-01-01');
  assert.equal(dayKey(new Date(2027, 0, 1, 0, 30)), '2027-01-01');
});

test('waktu yang dimundurkan selalu di dalam harinya dan tetap berurutan', () => {
  const { to } = dayRange('2026-12-31');
  const times = [1, 5 * 60_000, 50 * 60_000, 86_400_000, 40 * 86_400_000].map((late) => backAt('2026-12-31', to + late));
  assert.deepEqual([...times].sort((a, b) => a - b), times);
  for (const t of times) assert.ok(Number.isInteger(t) && dayKey(new Date(t + 1)) === '2026-12-31');
  assert.equal(backAt('2026-12-31', to - 5000), to - 5000);
});
