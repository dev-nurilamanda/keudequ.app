import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartCount, cartProfit, cartReducer, cartTotal, changeDue, quickCash } from '../src/lib/cart.ts';
import { filterProducts, usedCategories } from '../src/lib/search.ts';

const tg = { id: 'tg', name: 'Tempered glass Redmi Note 13', type: 'goods', category: 'Aksesoris', price: 25000, cost: 10000, stock: 5 };
const pulsa = { id: 'p10', name: 'Pulsa Telkomsel 10rb', type: 'digital', category: 'Pulsa & Kuota', price: 12000, cost: 10500 };
const lcd = { id: 'lcd', name: 'Ganti LCD Samsung A15', type: 'service', category: 'Servis', price: 350000 };

test('menambah produk yang sama menaikkan jumlah', () => {
  let c = cartReducer([], { type: 'add', product: tg });
  c = cartReducer(c, { type: 'add', product: tg });
  assert.equal(c.length, 1);
  assert.equal(c[0].qty, 2);
  assert.equal(cartCount(c), 2);
});

test('total, laba kotor mengabaikan baris tanpa harga modal', () => {
  let c = [tg, pulsa, lcd].reduce((acc, p) => cartReducer(acc, { type: 'add', product: p }), []);
  assert.equal(cartTotal(c), 25000 + 12000 + 350000);
  assert.equal(cartProfit(c), 15000 + 1500); // jasa tanpa modal tidak dihitung
});

test('ubah harga di keranjang dibulatkan & tidak negatif', () => {
  let c = cartReducer([], { type: 'add', product: pulsa });
  c = cartReducer(c, { type: 'setPrice', productId: 'p10', price: 11999.6 });
  assert.equal(c[0].price, 12000);
  c = cartReducer(c, { type: 'setPrice', productId: 'p10', price: -5 });
  assert.equal(c[0].price, 0);
});

test('jumlah 0 menghapus baris; clear mengosongkan', () => {
  let c = cartReducer([], { type: 'add', product: tg });
  c = cartReducer(c, { type: 'setQty', productId: 'tg', qty: 0 });
  assert.deepEqual(c, []);
  c = cartReducer(cartReducer([], { type: 'add', product: lcd }), { type: 'clear' });
  assert.deepEqual(c, []);
});

test('kembalian', () => {
  assert.equal(changeDue(37000, 50000), 13000);
  assert.equal(changeDue(37000, 37000), 0);
  assert.equal(changeDue(37000, 20000), null);
});

test('tombol uang cepat: uang pas + pecahan di atas total, maks 4, naik', () => {
  const q = quickCash(37000);
  assert.equal(q[0], 37000);
  assert.ok(q.length <= 4);
  assert.ok(q.slice(1).every((v) => v > 37000));
  assert.deepEqual([...q].sort((a, b) => a - b), q);
  assert.deepEqual(quickCash(50000), [50000, 60000, 100000]);
  assert.deepEqual(quickCash(37000), [37000, 40000, 50000, 100000]);
});

test('pencarian: semua kata harus cocok, tak peka huruf besar, plus filter kategori', () => {
  const all = [tg, pulsa, lcd];
  assert.deepEqual(filterProducts(all, 'redmi TEMP', null).map((p) => p.id), ['tg']);
  assert.deepEqual(filterProducts(all, 'servis', null).map((p) => p.id), ['lcd']); // cocok lewat kategori
  assert.deepEqual(filterProducts(all, '', 'Pulsa & Kuota').map((p) => p.id), ['p10']);
  assert.deepEqual(filterProducts(all, 'redmi', 'Servis'), []);
});

test('kategori terpakai mengikuti urutan bawaan, lalu abjad', () => {
  const order = ['Aksesoris', 'HP', 'Pulsa & Kuota', 'Servis'];
  const items = [{ name: 'a', category: 'Servis' }, { name: 'b', category: 'Charger' }, { name: 'c', category: 'Aksesoris' }, { name: 'd', category: 'Aksesoris' }];
  assert.deepEqual(usedCategories(items, order), ['Aksesoris', 'Servis', 'Charger']);
});
