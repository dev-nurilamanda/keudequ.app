import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resetPlan, resetSummary } from '../src/lib/reset.ts';

const data = {
  sales: ['s1', 's2'],
  journal: ['j1', 'j2', 'j3'],
  summaries: ['2026-12-20'],
  products: [
    { id: 'p1', type: 'goods' },
    { id: 'p2', type: 'digital' },
  ],
  wallets: [
    { id: 'cash', kind: 'cash' },
    { id: 'dana', kind: 'ewallet' },
  ],
};

test('Transaksi saja: hapus penjualan, jurnal, ringkasan; saldo dompet 0; produk utuh', () => {
  const p = resetPlan('trx', data);
  assert.deepEqual(p.deletes, ['sales/s1', 'sales/s2', 'journal/j1', 'journal/j2', 'journal/j3', 'dailySummary/2026-12-20']);
  assert.deepEqual(p.updates, [
    { path: 'wallets/cash', data: { balance: 0, opened: false } },
    { path: 'wallets/dana', data: { balance: 0, opened: false } },
  ]);
  assert.deepEqual(p.after, []);
});

test('Transaksi + stok: ditambah stok barang & terjual jadi 0 (produk digital tanpa stok)', () => {
  const p = resetPlan('stock', data);
  assert.deepEqual(p.updates.slice(2), [
    { path: 'products/p1', data: { sold: 0, stock: 0 } },
    { path: 'products/p2', data: { sold: 0 } },
  ]);
  assert.deepEqual(p.after, []);
});

test('Semua data usaha: produk dihapus, dompet selain Laci tunai dihapus SETELAH saldonya 0', () => {
  const p = resetPlan('all', data);
  assert.ok(p.deletes.includes('products/p1') && p.deletes.includes('products/p2'));
  assert.ok(!p.deletes.some((d) => d.startsWith('wallets/')));
  // rules: dompet hanya boleh dihapus bila saldo sudah 0 → tahap kedua
  assert.deepEqual(p.after, ['wallets/dana']);
});

test('ringkasan untuk konfirmasi', () => {
  assert.equal(resetSummary('trx', data), '2 penjualan, 3 catatan mutasi, 1 ringkasan harian, saldo 2 dompet jadi 0');
  assert.equal(resetSummary('stock', data), '2 penjualan, 3 catatan mutasi, 1 ringkasan harian, saldo 2 dompet jadi 0, stok 2 produk jadi 0');
  assert.equal(resetSummary('all', data), '2 penjualan, 3 catatan mutasi, 1 ringkasan harian, 2 produk, 1 dompet (Laci tunai tetap, saldo 0)');
});
