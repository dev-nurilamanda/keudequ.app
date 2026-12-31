import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bySource, filterOptions, fixFilter, matchFilter, NO_FILTER, pickSections } from '../src/lib/search.ts';

const P = (id, name, category, sold = 0) => ({ id, name, category, sold });
const list = [
  P('a', 'Pulsa Telkomsel 10.000', 'Pulsa', 9),
  P('b', 'Paket data Telkomsel Combo Sakti 14GB 30 hari', 'Paket Data', 5),
  P('c', 'Paket data by.U 7GB 5 hari', 'Paket Data', 0),
  P('d', 'Token PLN 20.000', 'Token Listrik', 0),
];
const cat = (category) => ({ ...NO_FILTER, category });
const shape = (s) => s.map((x) => [x.title, x.data.map((p) => p.id)]);

test('tanpa filter: Paling sering laku lalu Produk lainnya (seperti sekarang)', () => {
  assert.deepEqual(shape(pickSections(list, '', NO_FILTER)), [
    ['Paling sering laku', ['a', 'b']],
    ['Produk lainnya', ['c', 'd']],
  ]);
});

test('filter kategori: hanya kategori itu, judul berisi jumlah, terlaris dulu', () => {
  assert.deepEqual(shape(pickSections(list, '', cat('Paket Data'))), [['Paket Data · 2 produk', ['b', 'c']]]);
});

test('filter kategori + cari bekerja bersama', () => {
  assert.deepEqual(shape(pickSections(list, 'by.u', cat('Paket Data'))), [['Paket Data · 1 produk', ['c']]]);
  assert.deepEqual(shape(pickSections(list, 'telkomsel', NO_FILTER)), [['Hasil pencarian', ['a', 'b']]]);
  assert.deepEqual(pickSections(list, 'xl', cat('Paket Data')), []);
});

const Q = (id, category, provider, source) => ({ id, name: id, category, provider, source });
const shop = [
  Q('d1', 'Paket Data', 'Telkomsel', 'Dana'),
  Q('d2', 'Paket Data', 'by.U', 'Server A'),
  Q('d3', 'Paket Data', 'by.U', 'DANA'),
  Q('t1', 'Token Listrik', undefined, 'Server A'),
  Q('x1', 'Aksesoris', undefined, undefined),
];

test('filter: provider hanya untuk kategori yang memakainya, pilihan hanya yang punya produk', () => {
  assert.deepEqual(filterOptions(shop, NO_FILTER), { provider: [], source: ['DANA', 'Server A'] });
  assert.deepEqual(filterOptions(shop, cat('Paket Data')).provider, ['by.U', 'Telkomsel']);
  assert.deepEqual(filterOptions(shop, cat('Token Listrik')), { provider: [], source: ['Server A'] });
  assert.deepEqual(filterOptions(shop, { ...cat('Paket Data'), provider: 'Telkomsel' }).source, ['DANA']);
});

test('filter: "Dana" dan "DANA" sumber yang sama; ketiganya bekerja bersama', () => {
  assert.deepEqual(shop.filter((p) => matchFilter(p, { ...NO_FILTER, source: 'DANA' })).map((p) => p.id), ['d1', 'd3']);
  assert.deepEqual(shape(pickSections(shop, '', { category: 'Paket Data', provider: 'by.U', source: 'DANA' })), [['Paket Data · 1 produk', ['d3']]]);
  assert.deepEqual(shape(pickSections(shop, '', { ...NO_FILTER, source: 'Server A' })), [['2 produk', ['d2', 't1']]]);
});

test('filter: ganti kategori melepas pilihan yang tidak lagi cocok', () => {
  const f = { category: 'Paket Data', provider: 'by.U', source: 'Server A' };
  assert.deepEqual(fixFilter(shop, f), f);
  assert.deepEqual(fixFilter(shop, { ...f, category: 'Token Listrik' }), { category: 'Token Listrik', provider: null, source: 'Server A' });
  assert.deepEqual(fixFilter(shop, { ...f, category: null }), { category: null, provider: null, source: 'Server A' });
  assert.deepEqual(fixFilter(shop, { ...f, provider: 'Telkomsel' }), { category: 'Paket Data', provider: 'Telkomsel', source: null });
  assert.deepEqual(fixFilter(shop, cat('Sudah tidak ada')), NO_FILTER);
});

test('kategori dengan beberapa sumber dipisah per sumber; satu sumber tetap satu bagian', () => {
  const s = pickSections(shop.map((p) => (p.id === 'd2' ? { ...p, sold: 9 } : p)), '', cat('Paket Data'));
  assert.deepEqual(shape(s), [['Server A · 1 produk', ['d2']], ['DANA · 2 produk', ['d1', 'd3']]]);
  assert.ok(s.every((g) => g.bySource));
  assert.equal(bySource(shop.filter((p) => p.category === 'Token Listrik')), null);
  assert.equal(bySource([]), null);
  // Tanpa sumber selalu paling bawah, tidak hilang.
  assert.deepEqual(shape(bySource([shop[4], shop[0], { ...shop[4], id: 'x2', source: ' ' }])), [['DANA · 1 produk', ['d1']], ['Tanpa sumber · 2 produk', ['x1', 'x2']]]);
});
