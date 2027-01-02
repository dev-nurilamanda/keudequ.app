import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bySource, inSource, moveSource, readSourceOrder, sourceChoices, filterOptions, fixFilter, kindChoices, matchFilter, NO_FILTER, pickSections as sections } from '../src/lib/search.ts';

const ORDER = ['Pulsa', 'Paket Data', 'Token Listrik', 'Voucher', 'Aksesoris'];
const pickSections = (l, q, f) => sections(l, q, f, ORDER);
const P = (id, name, category, sold = 0, type = 'digital') => ({ id, name, category, sold, type });
const list = [
  P('a', 'Pulsa Telkomsel 10.000', 'Pulsa', 9),
  P('b', 'Paket data Telkomsel Combo Sakti 14GB 30 hari', 'Paket Data', 5),
  P('c', 'Paket data by.U 7GB 5 hari', 'Paket Data', 0),
  P('d', 'Token PLN 20.000', 'Token Listrik', 0),
];
const cat = (category) => ({ ...NO_FILTER, category });
const shape = (s) => s.map((x) => [x.title, x.data.map((p) => p.id)]);

test('Semua: satu bagian per kategori, terlaris dulu di dalamnya', () => {
  const more = [...list, P('e', 'Pulsa by.U 5.000', 'Pulsa', 12)];
  assert.deepEqual(shape(pickSections(more, '', NO_FILTER)), [
    ['Pulsa', ['e', 'a']],
    ['Paket Data', ['b', 'c']],
    ['Token Listrik', ['d']],
  ]);
});

test('voucher fisik dan paket data yang mirip tidak pernah satu bagian', () => {
  const twins = [P('v', 'Voucher by.U 10 GB 5 hari', 'Voucher', 9, 'goods'), P('j', 'Jajan 10 GB 5 hari', 'Paket Data', 7)];
  const s = pickSections(twins, '10 gb', NO_FILTER);
  assert.deepEqual(s.map((x) => [x.kind, x.title, x.data.map((p) => p.id)]), [['digital', 'Paket Data', ['j']], ['goods', 'Voucher', ['v']]]);
  // Kategori sama tetapi jenisnya beda juga dipisah, dan kunci bagiannya tidak bentrok.
  const same = pickSections([twins[0], P('g', 'Voucher game', 'Voucher')], '', NO_FILTER);
  assert.deepEqual(same.map((x) => x.key), ['digital/Voucher', 'goods/Voucher']);
});

test('pilihan jenis hanya yang punya produk, dengan kategorinya', () => {
  const twins = [...list, P('v', 'Voucher', 'Voucher', 0, 'goods')];
  assert.deepEqual(kindChoices(twins, ORDER).map((k) => [k.label, k.cats]), [
    ['Produk Digital', ['Pulsa', 'Paket Data', 'Token Listrik']],
    ['Produk Fisik', ['Voucher']],
  ]);
  assert.equal(kindChoices(list, ORDER).length, 1);
});

test('filter kategori: hanya kategori itu, judul berisi jumlah, terlaris dulu', () => {
  assert.deepEqual(shape(pickSections(list, '', cat('Paket Data'))), [['Paket Data · 2 produk', ['b', 'c']]]);
});

test('filter kategori + cari bekerja bersama', () => {
  assert.deepEqual(shape(pickSections(list, 'by.u', cat('Paket Data'))), [['Paket Data · 1 produk', ['c']]]);
  assert.deepEqual(shape(pickSections(list, 'telkomsel', NO_FILTER)), [['Pulsa', ['a']], ['Paket Data', ['b']]]);
  assert.deepEqual(pickSections(list, 'xl', cat('Paket Data')), []);
});

const Q = (id, category, provider, source) => ({ id, name: id, category, provider, source, type: category === 'Aksesoris' ? 'goods' : 'digital' });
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
  assert.deepEqual(shape(pickSections(shop, '', { ...NO_FILTER, source: 'Server A' })), [['Paket Data', ['d2']], ['Token Listrik', ['t1']]]);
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

test('di dalam kategori dipisah per provider atau merek; yang belum diisi paling bawah', () => {
  const v = (id, provider, sold, category = 'Voucher') => ({ id, name: id, category, provider, source: 'Grosir', sold, type: 'goods' });
  const goods = [v('t1', 'Telkomsel', 9), v('b1', 'by.U', 5), v('t2', 'telkomsel', 1), v('k', undefined, 20), v('c', 'Robot', 0, 'Aksesoris')];
  const s = pickSections(goods, '', NO_FILTER);
  assert.deepEqual(shape(s), [['Voucher · Telkomsel', ['t1', 't2']], ['Voucher · by.U', ['b1']], ['Voucher · Lainnya', ['k']], ['Aksesoris', ['c']]]);
  assert.equal(new Set(s.map((x) => x.key)).size, 4);
  assert.deepEqual(shape(pickSections(goods, '', cat('Voucher'))).map(([t]) => t), ['Voucher · Telkomsel', 'Voucher · by.U', 'Voucher · Lainnya']);
  assert.deepEqual(filterOptions(goods, cat('Aksesoris')).provider, ['Robot']);
});

test('kartu sumber modal: satu per sumber, urutan pemilik dulu, tanpa sumber paling akhir', () => {
  const S = (id, source, sold, category = 'Pulsa', type = 'digital') => ({ id, name: id, category, source, sold, type });
  const items = [S('a', 'Server A', 1), S('b', ' server a ', 1, 'Paket Data'), S('c', 'Server B', 9), S('d', undefined, 50), S('v', 'Rak', 3, 'Voucher', 'goods')];
  const shown = sourceChoices(items, [], ORDER);
  assert.deepEqual(shown.map((s) => [s.label, s.count, s.cats]), [['Server B', 1, ['Pulsa']], ['Rak', 1, ['Voucher']], ['Server A', 2, ['Pulsa', 'Paket Data']], ['Lainnya', 1, ['Pulsa']]]);
  assert.equal(shown[1].icon, 'cube-outline');
  // Setiap produk ada di tepat satu kartu.
  for (const p of items) assert.equal(shown.filter((s) => inSource(p, s.key)).length, 1);
  const keys = shown.map((s) => s.key);
  const saved = moveSource(['hilang'], keys, 2, -1);
  assert.deepEqual(sourceChoices(items, saved, ORDER).map((s) => s.label), ['Server B', 'Server A', 'Rak', 'Lainnya']);
  assert.equal(saved.at(-1), 'hilang');
  assert.deepEqual(moveSource([], keys, 0, -1), keys);
  // Sumber baru menyusul di belakang yang sudah diatur.
  assert.equal(sourceChoices([...items, S('z', 'Baru', 99)], saved, ORDER).at(-1).label, 'Baru');
});

test('urutan tersimpan yang rusak diabaikan', () => {
  assert.deepEqual(readSourceOrder(undefined), []);
  assert.deepEqual(readSourceOrder(['a', 1, 'a', null, '']), ['a', '']);
});
