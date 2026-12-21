import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartCost, cartCount, cartProfit, cartReducer, cartTotal, changeDue, quickCash, validateLine } from '../src/lib/cart.ts';
import { countText, methodKey, paymentLabel, saleTitle, summarize, topSellers, validatePayment } from '../src/lib/ledger.ts';
import { filterProducts, usedCategories } from '../src/lib/search.ts';

const line = (id, price, cost, qty = 1, type = 'digital') => ({ productId: id, name: id, type, price, cost, qty });

test('upsert menambah baris baru, lalu mengganti baris yang sama (bukan menggandakan)', () => {
  let c = cartReducer([], { type: 'upsert', line: line('tsel10', 12000, 10400) });
  c = cartReducer(c, { type: 'upsert', line: line('tsel10', 12000, 10400, 3) });
  assert.equal(c.length, 1);
  assert.equal(c[0].qty, 3);
  assert.equal(cartCount(c), 3);
});

test('total, modal, untung dari modal & harga jual per baris', () => {
  let c = [line('tsel10', 12000, 10400, 2), line('voucher', 15000, 12000, 1, 'goods')].reduce(
    (acc, l) => cartReducer(acc, { type: 'upsert', line: l }),
    [],
  );
  assert.equal(cartTotal(c), 39000);
  assert.equal(cartCost(c), 32800);
  assert.equal(cartProfit(c), 6200);
});

test('rugi tercatat negatif (jual di bawah modal)', () => {
  const c = cartReducer([], { type: 'upsert', line: line('x', 10000, 10400) });
  assert.equal(cartProfit(c), -400);
});

test('angka dibulatkan, tidak negatif, jumlah minimal 1', () => {
  const c = cartReducer([], { type: 'upsert', line: line('x', 11999.6, -5, 0) });
  assert.deepEqual([c[0].price, c[0].cost, c[0].qty], [12000, 0, 1]);
});

test('remove & clear', () => {
  let c = cartReducer([], { type: 'upsert', line: line('a', 1, 1) });
  c = cartReducer(c, { type: 'upsert', line: line('b', 1, 1) });
  assert.deepEqual(cartReducer(c, { type: 'remove', productId: 'a' }).map((l) => l.productId), ['b']);
  assert.deepEqual(cartReducer(c, { type: 'clear' }), []);
});

test('validasi isian: modal wajib diisi (0 boleh), harga jual wajib', () => {
  assert.equal(validateLine({ qty: 1, cost: '', price: '' }), 'Isi modal dan harga jualnya.');
  assert.match(validateLine({ qty: 1, cost: '', price: '5000' }), /modal/);
  assert.match(validateLine({ qty: 1, cost: '0', price: '' }), /harga jual/);
  assert.equal(validateLine({ qty: 1, cost: '0', price: '50000' }), null);
});

test('kembalian & tombol uang cepat', () => {
  assert.equal(changeDue(37000, 50000), 13000);
  assert.equal(changeDue(37000, 20000), null);
  assert.deepEqual(quickCash(50000), [50000, 60000, 100000]);
  assert.deepEqual(quickCash(37000), [37000, 40000, 50000, 100000]);
});

const sale = (over) => ({ items: [{ productId: 'p', name: 'Telkomsel 10rb', type: 'digital', price: 12000, cost: 10400, qty: 1 }], total: 12000, profit: 1600, paymentMethod: 'cash', voided: false, ...over });

test('ringkasan: transaksi batal tidak dihitung, utang dijumlah terpisah', () => {
  const s = summarize([
    sale(),
    sale({ paymentMethod: 'debt', debtor: 'Bang Din', total: 30000, profit: 3000, items: [{ productId: 'k', name: 'Kuota', price: 30000, cost: 27000, qty: 1 }] }),
    sale({ voided: true }),
  ]);
  assert.deepEqual(s, { count: 2, revenue: 42000, profit: 4600, cost: 37400, debt: 30000 });
});

test('kunci & label cara bayar (akun pakai ID, nama boleh diganti)', () => {
  assert.equal(methodKey({ paymentMethod: 'account', accountId: 'a1' }), 'acc_a1');
  assert.equal(methodKey({ paymentMethod: 'debt' }), 'debt');
  assert.equal(paymentLabel({ paymentMethod: 'account', accountName: 'BSI' }), 'BSI');
  assert.equal(paymentLabel({ paymentMethod: 'debt', debtor: 'Bang Din' }), 'Utang, Bang Din');
  assert.equal(paymentLabel({ paymentMethod: 'qris' }), 'QRIS'); // data lama tetap terbaca
});

test('validasi pembayaran: utang wajib nama', () => {
  assert.equal(validatePayment({ kind: 'debt', debtor: '  ' }), 'Tulis nama yang berutang.');
  assert.equal(validatePayment({ kind: 'debt', debtor: 'Bang Din' }), null);
  assert.equal(validatePayment(null), 'Pilih cara bayar.');
});

test('judul transaksi', () => {
  assert.equal(saleTitle([{ name: 'Voucher 3 GB', qty: 2 }]), 'Voucher 3 GB ×2');
  assert.equal(saleTitle([{ name: 'A', qty: 1 }, { name: 'B', qty: 1 }, { name: 'C', qty: 1 }]), 'A, B +1');
});

test('paling sering laku: urut jumlah terjual, abaikan yang belum laku', () => {
  const ps = [{ id: 'a', sold: 2 }, { id: 'b', sold: 0 }, { id: 'c', sold: 9 }, { id: 'd' }];
  assert.deepEqual(topSellers(ps).map((p) => p.id), ['c', 'a']);
});

const tg = { id: 'tg', name: 'Tempered glass Redmi Note 13', category: 'Aksesoris' };
const pulsa = { id: 'p10', name: 'Telkomsel 10rb', category: 'Pulsa & Kuota', source: 'WeKios' };
const lcd = { id: 'lcd', name: 'Ganti LCD Samsung A15', category: 'Servis' };

test('pencarian: semua kata cocok di nama/kategori/sumber, plus filter kategori', () => {
  const all = [tg, pulsa, lcd];
  assert.deepEqual(filterProducts(all, 'redmi TEMP', null).map((p) => p.id), ['tg']);
  assert.deepEqual(filterProducts(all, 'servis', null).map((p) => p.id), ['lcd']);
  assert.deepEqual(filterProducts(all, 'wekios', null).map((p) => p.id), ['p10']);
  assert.deepEqual(filterProducts(all, '', 'Pulsa & Kuota').map((p) => p.id), ['p10']);
  assert.deepEqual(filterProducts(all, 'redmi', 'Servis'), []);
});

test('kategori terpakai mengikuti urutan bawaan, lalu abjad', () => {
  const order = ['Aksesoris', 'HP', 'Pulsa & Kuota', 'Servis'];
  const items = [{ name: 'a', category: 'Servis' }, { name: 'b', category: 'Charger' }, { name: 'c', category: 'Aksesoris' }];
  assert.deepEqual(usedCategories(items, order), ['Aksesoris', 'Servis', 'Charger']);
});

test('countText: transaksi batal tetap disebut sebagai jejak', () => {
  assert.equal(countText(2, 0), '2 transaksi');
  assert.equal(countText(0, 1), '0 transaksi · 1 dibatalkan');
});

test('tambah produk cepat dari Catat transaksi: produk baru langsung masuk keranjang, jumlah 1 (Nuril 21 Des)', async () => {
  const { newProductLine } = await import('../src/lib/cart.ts');
  // Given produk baru "Pulsa XL 25rb" modal 24.700 jual 27.000, When disimpan, Then 1 baris keranjang.
  const l = newProductLine('p1', { name: 'Pulsa XL 25rb', type: 'digital', price: 27000, cost: 24700, source: 'Digipos' });
  assert.deepEqual(l, { productId: 'p1', name: 'Pulsa XL 25rb', type: 'digital', price: 27000, cost: 24700, qty: 1, source: 'Digipos' });
  assert.equal(cartTotal(cartReducer([], { type: 'upsert', line: l })), 27000);
  // Modal dikosongkan (diisi saat menjual) → 0 di keranjang, bisa diubah lewat baris keranjang.
  assert.equal(newProductLine('p2', { name: 'Servis', type: 'service', price: 50000 }).cost, 0);
});
