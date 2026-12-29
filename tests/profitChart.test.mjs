import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayTicks, fillDays, smoothPath } from '../src/lib/profitChart.ts';

test('hari tanpa catatan diisi 0, terlama dulu', () => {
  assert.deepEqual(fillDays([{ day: '2026-11-05', net: 300 }, { day: '2026-11-02', net: -100 }]), [
    { day: '2026-11-02', net: -100 },
    { day: '2026-11-03', net: 0 },
    { day: '2026-11-04', net: 0 },
    { day: '2026-11-05', net: 300 },
  ]);
  assert.deepEqual(fillDays([]), []);
});

test('garis halus lewat tepat di tiap angka dan tidak pernah melewatinya', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 300; run++) {
    const pts = Array.from({ length: 2 + (run % 30) }, (_, i) => [i * 11, rnd() < 0.2 ? 50 : rnd() * 200 - 60]);
    const seg = smoothPath(pts).split('C').map((s) => s.replace('M', '').split(' ').map(Number));
    pts.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(seg[i].at(k - 2) - v) < 0.01)));
    for (let i = 1; i < pts.length; i++) {
      const y = [seg[i - 1].at(-1), seg[i][1], seg[i][3], seg[i][5]];
      const [lo, hi] = [Math.min(y[0], y[3]) - 0.02, Math.max(y[0], y[3]) + 0.02];
      for (let t = 0; t <= 1; t += 0.05) {
        const u = 1 - t;
        const v = u ** 3 * y[0] + 3 * u * u * t * y[1] + 3 * u * t * t * y[2] + t ** 3 * y[3];
        assert.ok(v >= lo && v <= hi, `${v} di luar ${lo}..${hi}`);
      }
    }
  }
});

test('tulisan hari: seminggu semua, sebulan tiap 5 hari, yang dipilih selalu ada dan tidak bertabrakan', () => {
  assert.deepEqual(dayTicks(7, 3), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(dayTicks(31, 30), [0, 5, 10, 15, 20, 25, 30]);
  assert.deepEqual(dayTicks(31, 21), [0, 5, 10, 15, 21, 25, 30]);
});
