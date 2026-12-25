import assert from 'node:assert/strict';
import { test } from 'node:test';
import { methodTotals, paymentLabel } from '../src/lib/ledger.ts';
import { recount } from '../src/lib/recount.ts';
import { isBalanced, reverseLines, saleLines, walletDeltas } from '../src/lib/wallets.ts';

const w = (id, name, kind) => ({ id, name, kind, payable: true, source: kind === 'server' || kind === 'goods', balance: 0, opened: true, active: true, order: 0 });
const WALLETS = [w('cash', 'Laci tunai', 'cash'), w('dana', 'DANA', 'ewallet'), w('rak', 'Persediaan', 'goods')];
const voucher = { productId: 'v', name: 'Voucher', type: 'goods', price: 17000, cost: 14600, qty: 1 };
const sale = { day: '2026-12-26', items: [voucher], total: 17000, profit: 2400, paymentMethod: 'cash', split: { id: 'dana', name: 'DANA', amount: 5000 }, voided: false };

test('Given voucher 17.000 dibayar 12.000 tunai + 5.000 DANA, Then satu jurnal: laci +12.000, DANA +5.000, penjualan tetap 17.000', () => {
  const l = saleLines(sale, WALLETS);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { cash: 12000, dana: 5000, rak: -14600 });
  assert.equal(l.find((x) => x.acc === 'revenue').amt, -17000);
});

test('dibatalkan: laci dan DANA kembali seperti semula', () => {
  assert.deepEqual(walletDeltas(reverseLines(saleLines(sale, WALLETS))), { cash: -12000, dana: -5000, rak: 14600 });
});

test('dengan diskon: yang dibagi adalah yang dibayar, bukan harga penuh', () => {
  const l = saleLines({ ...sale, total: 16000, discount: 1000, split: { id: 'dana', amount: 4000 } }, WALLETS);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { cash: 12000, dana: 4000, rak: -14600 });
  assert.equal(l.find((x) => x.acc === 'revenue').amt, -17000);
});

test('dompet sisanya belum ada → tidak dijurnal, bukan jurnal salah', () => {
  assert.equal(saleLines({ ...sale, split: { id: 'hilang', amount: 5000 } }, WALLETS), null);
});

test('banyak sumber modal + diskon + bayar campur: tidak lebih dari 12 baris (batas rules)', () => {
  const names = [...'ABCDEFGH'];
  const items = names.map((source, i) => ({ cost: 1000 * (i + 1), qty: 1, source }));
  const l = saleLines({ ...sale, total: 40000, discount: 1000, items }, [...WALLETS, ...names.map((n) => w(n.toLowerCase(), n, 'server'))]);
  assert.ok(isBalanced(l));
  assert.ok(l.length <= 12, `${l.length} baris`);
});

test('ringkasan harian dibagi dua cara bayar; penjualan biasa tetap satu', () => {
  assert.deepEqual(methodTotals(sale), { cash: 12000, acc_dana: 5000 });
  assert.deepEqual(methodTotals({ ...sale, split: undefined }), { cash: 17000 });
  assert.deepEqual(recount([sale]).days['2026-12-26'].byMethod, { cash: 12000, acc_dana: 5000 });
});

test('label cara bayar menyebut keduanya', () => {
  assert.equal(paymentLabel(sale), 'Tunai + DANA');
  assert.equal(paymentLabel({ ...sale, split: undefined }), 'Tunai');
});
