import test from 'node:test';
import assert from 'node:assert/strict';
import { DENOMINATIONS, cashLines, cashTotal, pressKey } from '../src/lib/denominations.ts';

test('hitung per pecahan: total = nominal × lembar, kosong = 0', () => {
  assert.equal(cashTotal({}), 0);
  assert.equal(cashTotal({ 500: '3', 1000: '12', 2000: '', 100000: '02' }), 213_500);
  assert.deepEqual(cashLines({ 5000: '4' }).filter((l) => l.count), [{ value: 5000, count: 4, total: 20_000 }]);
  assert.deepEqual(DENOMINATIONS, [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000]);
});

test('papan angka: mengetik, menghapus, dan hanya mengubah pecahan yang dipilih', () => {
  const type = (keys, start = {}) => keys.reduce((p, k) => pressKey(p, 20000, k), start);
  assert.deepEqual(type(['1', '2']), { 20000: '12' });
  assert.deepEqual(type(['0', '5']), { 20000: '5' });
  assert.deepEqual(type(['1', '2', 'del']), { 20000: '1' });
  assert.deepEqual(type(['del']), { 20000: '' });
  assert.deepEqual(type(['1', '2', '3', '4', '5']), { 20000: '1234' });
  assert.deepEqual(type(['3'], { 500: '4' }), { 500: '4', 20000: '3' });
});
