import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productErrors } from '../src/lib/productRules.ts';

const ok = { name: 'Internet 10 GB', type: 'digital', category: 'Paket Data', provider: 'by.U', source: 'Server A', cost: 15_000, price: 17_000 };
const bad = (x) => Object.keys(productErrors({ ...ok, ...x }));

test('lengkap: boleh disimpan; kosong semua: semua ditandai sekaligus', () => {
  assert.deepEqual(bad({}), []);
  assert.deepEqual(bad({ name: ' ', provider: '', source: '', cost: undefined, price: 0 }), ['name', 'provider', 'source', 'cost', 'price']);
});

test('barang: merek wajib untuk kategori yang dikenal, boleh kosong untuk kategori buatan sendiri', () => {
  const g = { type: 'goods', stock: 1, provider: undefined };
  assert.equal(productErrors({ ...ok, ...g, category: 'Charger' }).provider, 'Pilih merek dulu');
  assert.equal(productErrors({ ...ok, ...g, category: 'Case HP' }).provider, 'Pilih merek HP dulu');
  assert.deepEqual(bad({ ...g, category: 'Minuman' }), []);
});

test('provider hanya wajib bila kategorinya memakai provider', () => {
  assert.deepEqual(bad({ category: 'Token Listrik', provider: undefined }), []);
  assert.deepEqual(bad({ category: 'Voucher', provider: undefined }), ['provider']);
});

test('modal 0 dan stok 0 boleh asal diketik; harga jual harus lebih dari 0', () => {
  const goods = { type: 'goods', category: 'Aksesoris', provider: 'Tanpa merek' };
  assert.deepEqual(bad({ ...goods, cost: 0, stock: 0 }), []);
  assert.deepEqual(bad({ ...goods, stock: NaN }), ['stock']);
  assert.deepEqual(bad({ ...goods, stock: undefined }), ['stock']);
  assert.deepEqual(bad({ price: 0 }), ['price']);
});

test('jasa: modal tetap wajib; sumber modal tidak diminta bila modalnya 0', () => {
  const jasa = { type: 'service', category: 'Servis', provider: undefined, source: '' };
  assert.deepEqual(bad({ ...jasa, cost: 0 }), []);
  assert.deepEqual(bad({ ...jasa, cost: undefined }), ['source', 'cost']);
  assert.deepEqual(bad({ ...jasa, cost: 50_000 }), ['source']);
});
