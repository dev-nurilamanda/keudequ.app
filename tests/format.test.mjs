import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseQty, qtyText } from '../src/lib/format.ts';

test('stok dibaca gaya Indonesia: titik ribuan, koma desimal', () => {
  const cases = { '1.000': 1000, '12.500': 12500, '1.000,5': 1000.5, '1,5': 1.5, '1.5': 1.5, '-3': -3, ' 10 ': 10 };
  for (const [text, n] of Object.entries(cases)) assert.equal(parseQty(text), n, text);
  for (const bad of ['', '-', '1,2,3', 'abc']) assert.ok(Number.isNaN(parseQty(bad)), bad);
});

test('stok yang sudah tersimpan tidak berubah saat form dibuka lalu disimpan lagi', () => {
  for (const n of [0, 7, 1000, 1.5, 1.125, -2]) assert.equal(parseQty(qtyText(n)), n);
});
