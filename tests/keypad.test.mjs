import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasOp, pressPad, solve, sumText, sumValue } from '../src/lib/keypad.ts';

const type = (keys, value = '', sum = null) => keys.reduce((s, k) => pressPad(s, value, k), sum);

test('mengetik biasa: 100.000 empat ketukan', () => {
  const s = type(['1', '0', '0', '000']);
  assert.equal(s, '100000');
  assert.equal(hasOp(s), false);
  assert.equal(sumValue(s), '100000');
});

test('kolom baru disentuh: angka mengganti, tanda melanjutkan, hapus mengosongkan', () => {
  assert.equal(type(['3', '000'], '5000'), '3000');
  assert.equal(type(['+', '2', '000'], '5000'), '5000+2000');
  assert.equal(type(['del'], '5000'), '');
  assert.equal(type(['0'], '5000'), '');
  assert.equal(type(['000'], '5000'), '');
  assert.equal(type(['+']), null);
});

test('hitungan: tambah, kurang, kali didahulukan', () => {
  assert.equal(solve('50000+25000').value, 75000);
  assert.equal(solve('800500-800000').value, 500);
  assert.equal(solve('2+3x4').value, 14);
  assert.equal(solve('10000-2000x3').value, 4000);
  assert.equal(solve('2x3x4-5+1').value, 20);
  assert.equal(solve('50000-0').value, 50000);
  assert.equal(solve('5000x0').value, 0);
});

test('belum selesai, minus, terlalu besar: tidak boleh disimpan', () => {
  assert.deepEqual(solve('50000+'), { value: 50000, problem: 'open' });
  assert.equal(solve('500-800').problem, 'minus');
  assert.equal(sumValue('500-800'), '');
  assert.equal(solve('9999999999x2').problem, 'big');
  assert.equal(sumValue('9999999999x2'), '');
  assert.equal(solve('50000+25000').problem, undefined);
});

test('tanda kedua mengganti tanda pertama; hapus satu-satu', () => {
  assert.equal(type(['5', '+', '-']), '5-');
  assert.equal(type(['5', '+', '2', 'del', 'del']), '5');
  assert.equal(type(['5', '+', '0', '7']), '5+7');
  assert.equal(type(['5', '+', 'clear']), '');
});

test('sama dengan: selesai, kecuali hasilnya ditolak', () => {
  assert.equal(pressPad('50000+25000', '75000', '='), null);
  assert.equal(pressPad('50000+', '50000', '='), null);
  assert.equal(pressPad('5-9', '', '='), '5-9');
  assert.equal(pressPad(null, '75000', '='), null);
});

test('tulisan di bar', () => {
  assert.equal(sumText('50000+25000'), '50.000 + 25.000');
  assert.equal(sumText('800500-'), '800.500 −');
  assert.equal(sumText('5000x3-0'), '5.000 × 3 − 0');
});
