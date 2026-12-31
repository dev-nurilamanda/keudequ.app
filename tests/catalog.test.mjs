import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_SOURCES,
  groupProducts,
  makerOf,
  makerOptions,
  marginOf,
  mergeOptions,
  pickOrAdd,
} from '../src/lib/categories.ts';
import { filterProducts } from '../src/lib/search.ts';

const maker = (c, t = 'goods') => makerOf(t, c)?.id ?? null;

test('tiap kategori memakai pembeda yang cocok', () => {
  for (const c of ['Pulsa', 'Paket Data', 'Pulsa & Kuota', 'Kuota Internet', 'Perdana', 'Kartu Paket', 'Voucher']) assert.equal(maker(c), 'provider', c);
  for (const c of ['Case HP', 'Casing', 'Tempered Glass', 'Anti Gores', 'HP', 'LCD']) assert.equal(maker(c), 'phone', c);
  for (const c of ['Aksesoris', 'Charger', 'Charger HP', 'Cas', 'Kabel Data', 'Earphone', 'Power Bank', 'Powerbank', 'Kartu Memori']) assert.equal(maker(c), 'accessory', c);
  assert.equal(maker('Rokok'), 'cigarette');
  assert.equal(makerOf('goods', 'Minuman').required, false);
  assert.equal(maker('Paket Data', 'digital'), 'provider');
  for (const c of ['Token Listrik', 'E-Wallet']) assert.equal(maker(c, 'digital'), null, c);
  assert.equal(maker('Servis', 'service'), null);
});

test('merek yang pernah dipakai hanya muncul di kelompoknya', () => {
  const items = [
    { type: 'goods', category: 'Charger', provider: 'Merek Baru' },
    { type: 'goods', category: 'Voucher', provider: 'Provider Baru' },
    { type: 'goods', category: 'Minuman', provider: 'Teh' },
  ];
  const opts = (c) => makerOptions(makerOf('goods', c), c, items);
  assert.ok(opts('Kabel Data').includes('Merek Baru') && !opts('Kabel Data').includes('Provider Baru'));
  assert.ok(opts('Kartu Paket').includes('Provider Baru') && !opts('Kartu Paket').includes('Merek Baru'));
  assert.deepEqual(opts('Minuman'), ['Teh']);
  assert.deepEqual(opts('Makanan'), []);
});

test('pilihan: bawaan dulu, lalu yang dipakai urut abjad, tanpa duplikat beda huruf', () => {
  assert.deepEqual(mergeOptions(['WeKios', 'Digipos', ...DEFAULT_SOURCES], ['Toko Jaya', 'wekios', undefined, ' Agen Pulsa ', 'Toko Jaya']), [
    'WeKios',
    'Digipos',
    'Grosir',
    'Agen Pulsa',
    'Toko Jaya',
  ]);
});

test('menambah pilihan baru: spasi dirapikan, yang sudah ada dipakai ulang', () => {
  const opts = ['WeKios', 'Digipos'];
  assert.equal(pickOrAdd(opts, '  toko   jaya '), 'toko jaya');
  assert.equal(pickOrAdd(opts, 'DIGIPOS'), 'Digipos');
  assert.equal(pickOrAdd(opts, '   '), null);
});

test('untung per produk: null tanpa modal, negatif bila rugi', () => {
  assert.equal(marginOf({ price: 22000, cost: 20500 }), 1500);
  assert.equal(marginOf({ price: 18000, cost: 19000 }), -1000);
  assert.equal(marginOf({ price: 50000 }), null);
});

test('daftar produk: per kategori sesuai urutan bawaan, nama urut angka, "Tidak dijual" paling bawah', () => {
  const g = groupProducts([
    { name: 'Telkomsel 20rb', category: 'Pulsa' },
    { name: 'Casing', category: 'Aksesoris' },
    { name: 'Telkomsel 5 GB', category: 'Paket Data' },
    { name: 'Telkomsel 10rb', category: 'Pulsa' },
    { name: 'Kipas', category: 'Zzz Lain' },
    { name: 'XL 5rb', category: 'Pulsa', active: false },
  ]);
  assert.deepEqual(
    g.map((x) => x.title),
    ['Pulsa', 'Paket Data', 'Aksesoris', 'Zzz Lain', 'Tidak dijual'],
  );
  assert.deepEqual(
    g[0].data.map((p) => p.name),
    ['Telkomsel 10rb', 'Telkomsel 20rb'],
  );
  assert.equal(g.at(-1).inactive, true);
  assert.deepEqual(g.at(-1).data.map((p) => p.name), ['XL 5rb']);
});

test('pencarian juga mencocokkan provider', () => {
  const items = [
    { name: 'Voucher 5 GB', category: 'Voucher', provider: 'Telkomsel' },
    { name: 'Casing', category: 'Aksesoris' },
  ];
  assert.deepEqual(
    filterProducts(items, 'telkomsel', null).map((p) => p.name),
    ['Voucher 5 GB'],
  );
});
