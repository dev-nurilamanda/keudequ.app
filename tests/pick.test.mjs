import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickSections } from '../src/lib/search.ts';

const P = (id, name, category, sold = 0) => ({ id, name, category, sold });
const list = [
  P('a', 'Pulsa Telkomsel 10.000', 'Pulsa', 9),
  P('b', 'Paket data Telkomsel Combo Sakti 14GB 30 hari', 'Paket Data', 5),
  P('c', 'Paket data by.U 7GB 5 hari', 'Paket Data', 0),
  P('d', 'Token PLN 20.000', 'Token Listrik', 0),
];
const shape = (s) => s.map((x) => [x.title, x.data.map((p) => p.id)]);

test('tanpa filter: Paling sering laku lalu Produk lainnya (seperti sekarang)', () => {
  assert.deepEqual(shape(pickSections(list, '', null)), [
    ['Paling sering laku', ['a', 'b']],
    ['Produk lainnya', ['c', 'd']],
  ]);
});

test('filter kategori: hanya kategori itu, judul berisi jumlah, terlaris dulu', () => {
  assert.deepEqual(shape(pickSections(list, '', 'Paket Data')), [['Paket Data · 2 produk', ['b', 'c']]]);
});

test('filter kategori + cari bekerja bersama', () => {
  assert.deepEqual(shape(pickSections(list, 'by.u', 'Paket Data')), [['Paket Data · 1 produk', ['c']]]);
  assert.deepEqual(shape(pickSections(list, 'telkomsel', null)), [['Hasil pencarian', ['a', 'b']]]);
  assert.deepEqual(pickSections(list, 'xl', 'Paket Data'), []);
});
