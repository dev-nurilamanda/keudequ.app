import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_SOURCES,
  groupProducts,
  marginOf,
  mergeOptions,
  pickOrAdd,
  showProvider,
  usesProvider,
} from '../src/lib/categories.ts';
import { filterProducts } from '../src/lib/search.ts';

test('provider muncul hanya untuk kategori pulsa & data', () => {
  for (const c of ['Pulsa', 'Paket Data', 'Pulsa & Kuota', 'Kuota Internet', 'Perdana', 'Voucher']) assert.ok(usesProvider(c), c);
  for (const c of ['Aksesoris', 'Servis', 'Token Listrik', 'E-Wallet', 'Rokok', 'HP']) assert.ok(!usesProvider(c), c);
});

test('provider yang sudah terisi tetap tampil walau kategori diganti (data tidak hilang diam-diam)', () => {
  assert.equal(showProvider('Aksesoris', 'Telkomsel'), true);
  assert.equal(showProvider('Aksesoris', '  '), false);
  assert.equal(showProvider('Aksesoris', undefined), false);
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
