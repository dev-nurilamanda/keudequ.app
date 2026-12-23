import test from 'node:test';
import assert from 'node:assert/strict';
import { DENOMINATIONS, cashLines, cashTotal } from '../src/lib/denominations.ts';

test('hitung per pecahan: total = nominal × lembar, kosong = 0', () => {
  assert.equal(cashTotal({}), 0);
  assert.equal(cashTotal({ 500: '3', 1000: '12', 2000: '', 100000: '02' }), 213_500);
  assert.deepEqual(cashLines({ 5000: '4' }).filter((l) => l.count), [{ value: 5000, count: 4, total: 20_000 }]);
  assert.deepEqual(DENOMINATIONS, [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000]);
});
