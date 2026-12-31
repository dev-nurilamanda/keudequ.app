import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcReducer, calcText, calcTotal, changeNotes, EMPTY_CALC, heldTotal, parseHeld, payChips, pruneHeld, toHeld, waiting } from '../src/lib/calculator.ts';

const line = (id, name, price) => ({ productId: id, name, type: 'digital', price, cost: price - 2000, qty: 1 });
const pulsa = line('p', 'Pulsa 5.000', 7000);
const paket = line('k', 'Paket 10 GB', 17000);
const keys = (c, ...ks) => ks.reduce((s, key) => calcReducer(s, { type: 'key', key }), c);
const qty = (c, l, n) => calcReducer(c, { type: 'qty', line: l, qty: n });

test('ketik harga, tambah barang, lalu uang pelanggan', () => {
  let c = keys(EMPTY_CALC, '1', '7', '000', '+', '5', '000');
  assert.equal(calcTotal(c), 22000);
  assert.equal(calcText(c), '17.000 + 5.000');
  c = calcReducer(c, { type: 'pay', value: 50000 });
  assert.equal(c.field, 'paid');
  assert.equal(calcTotal(keys(c, '+', '1')), 22000, 'mengetik di Dibayar tidak mengubah Belanja');
  const h = toHeld(c, 'a', 5);
  assert.deepEqual(h, { id: 'a', at: 5, cart: [], typed: [17000, 5000], paid: 50000 });
  assert.equal(h.paid - heldTotal(h), 28000);
});

test('pilih produk: jumlah naik, turun, dan 0 = batal; bercampur dengan angka yang diketik', () => {
  let c = qty(qty(qty(EMPTY_CALC, pulsa, 1), pulsa, 2), paket, 1);
  assert.equal(calcTotal(c), 31000);
  assert.equal(calcText(c), '2× Pulsa 5.000 + Paket 10 GB');
  c = keys(c, '3', '000');
  assert.equal(calcTotal(c), 34000);
  c = qty(qty(c, pulsa, 0), paket, 0);
  assert.equal(calcTotal(c), 3000);
  assert.deepEqual(c.cart, []);
});

test('hapus: angka dulu, lalu produk terakhir satu per satu; C mengosongkan kolom yang aktif saja', () => {
  let c = keys(qty(EMPTY_CALC, pulsa, 2), '5', '+', '3');
  c = keys(c, 'del', 'del', 'del');
  assert.equal(calcTotal(c), 14000);
  c = keys(c, 'del');
  assert.equal(calcTotal(c), 7000);
  assert.deepEqual(keys(c, 'del', 'del', 'del'), EMPTY_CALC);
  const paid = calcReducer(c, { type: 'pay', value: 10000 });
  assert.equal(calcTotal(keys(paid, 'clear')), 7000);
  assert.equal(keys(paid, 'clear').paid, '');
});

test('nol di depan, 000 saat kosong, dan angka terlalu panjang', () => {
  assert.equal(calcTotal(keys(EMPTY_CALC, '0', '000', '5')), 5);
  assert.equal(calcTotal(keys(EMPTY_CALC, '9', '000', '000', '000', '000')), 900000000);
  assert.deepEqual(keys(EMPTY_CALC, '+'), EMPTY_CALC);
});

test('uang kurang atau kosong tidak masuk Belum dicatat', () => {
  const c = keys(EMPTY_CALC, '9', '000');
  assert.equal(toHeld(c, 'a', 1), null);
  assert.equal(toHeld(calcReducer(c, { type: 'pay', value: 5000 }), 'a', 1), null);
  assert.ok(toHeld(calcReducer(c, { type: 'pay', value: 9000 }), 'a', 1));
  assert.equal(toHeld(calcReducer(EMPTY_CALC, { type: 'pay', value: 5000 }), 'a', 1), null);
});

test('pecahan kembalian selalu berjumlah sama', () => {
  assert.deepEqual(changeNotes(28000), { text: '20.000 · 5.000 · 2.000 · 1.000', rest: 0 });
  assert.deepEqual(changeNotes(19700), { text: '10.000 · 5.000 · 2×2.000 · 500', rest: 200 });
  assert.deepEqual(changeNotes(0), { text: '', rest: 0 });
});

test('tombol cepat selalu di atas belanja', () => {
  assert.deepEqual(payChips(7000), [10000, 20000, 50000]);
  assert.deepEqual(payChips(22000), [50000, 100000]);
  assert.deepEqual(payChips(50000), [100000, 150000]);
  assert.deepEqual(payChips(120000), [150000, 200000]);
  assert.deepEqual(payChips(0), [20000, 50000, 100000]);
  for (let t = 500; t < 400000; t += 500) {
    const v = payChips(t);
    assert.ok(v.length >= 2 && v.length <= 3 && v.every((n) => n > t) && new Set(v).size === v.length, String(t));
  }
});

test('daftar: yang dicatat hilang besok, yang belum tetap; berkas rusak tidak menjatuhkan aplikasi', () => {
  const h = (id, done) => ({ id, at: 1, cart: [], typed: [5000], paid: 5000, ...(done ? { done } : {}) });
  const list = [h('a'), h('b', '2026-12-31'), h('c', '2027-01-01')];
  assert.deepEqual(pruneHeld(list, '2027-01-01').map((x) => x.id), ['a', 'c']);
  assert.equal(waiting(list), 1);
  assert.deepEqual(parseHeld(JSON.stringify(list)), list);
  assert.deepEqual(parseHeld('[{"id":'), []);
  assert.deepEqual(parseHeld('{}'), []);
  assert.deepEqual(parseHeld('[null,{"id":1}]'), []);
});
