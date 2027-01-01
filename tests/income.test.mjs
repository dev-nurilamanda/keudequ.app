import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookWarnings, buildBook } from '../src/lib/books.ts';
import { historyEvents } from '../src/lib/history.ts';
import { incomeError, incomeLines, unincomeLines } from '../src/lib/income.ts';
import { journalRows } from '../src/lib/journalSheet.ts';
import { owedOf } from '../src/lib/ledger.ts';
import { monthReport } from '../src/lib/monthReport.ts';
import { QRIS } from '../src/lib/platforms.ts';
import { unpaidIn } from '../src/lib/profitShare.ts';
import { buildRecap } from '../src/lib/recap.ts';
import { adminFor, defaultFee, shortage, trxLines, trxMoney, validateTrx } from '../src/lib/transfer.ts';
import { describe, isBalanced, openingLines, reverseLines } from '../src/lib/wallets.ts';

const W = (id, name, kind, code) => ({ id, name, kind, code, order: code, payable: true, source: false, opened: true, active: true, balance: 0 });
const wallets = [W('cash', 'Laci tunai', 'cash', 1101), W('sb', 'Superbank', 'bank', 1201)];
let n = 0;
const j = (day, kind, lines, x = {}) => {
  assert.ok(isBalanced(lines));
  return { id: `j${++n}`, day, at: new Date(2027, 0, Number(day.slice(8)), 12).getTime() + n, kind, note: '', lines, wallets: [], by: 'own', ...x };
};
const bunga = j('2027-01-05', 'move', incomeLines('bunga', 'sb', 80), { note: 'Bunga', meta: { act: 'income', to: 'Superbank' } });
const cashback = j('2027-01-06', 'move', incomeLines('cashback', 'sb', 500), { note: 'Cashback', meta: { act: 'income', to: 'Superbank' } });
const batal = j('2027-01-07', 'move', unincomeLines(cashback), { note: 'Cashback', ref: cashback.id, meta: { act: 'unincome', to: 'Superbank' } });

test('bunga: saldo naik, ikut untung bersih hari dan bulan, bukan penjualan', () => {
  const day = buildRecap('2027-01-05', [], [bunga], []);
  assert.deepEqual([day.income, day.netProfit, day.revenue, day.expense], [80, 80, 0, 0]);
  const r = monthReport('2027-01', [], [bunga, cashback]);
  assert.deepEqual([r.income, r.netProfit, r.revenue], [580, 580, 0]);
  assert.deepEqual(r.incomes.map((p) => [p.name, p.amount]), [['Cashback Superbank', 500], ['Bunga Superbank', 80]]);
  assert.equal(r.days.reduce((s, d) => s + d.net, 0), r.netProfit);
});

test('bunga/cashback dibatalkan: saldo dan untung kembali, kedua catatan tetap tampil', () => {
  const r = monthReport('2027-01', [], [bunga, cashback, batal]);
  assert.deepEqual([r.income, r.netProfit], [80, 80]);
  assert.deepEqual(r.incomes.map((p) => p.name), ['Bunga Superbank']);
  assert.deepEqual(describe(batal, 'sb', -500), { title: 'Cashback dibatalkan', sub: 'Pendapatan lain' });
  const view = (day, js) => historyEvents({ day, journals: js, sales: [], bons: null, wallets, isOwner: true, ownerUid: 'own' }).map((e) => [e.title, e.amount, e.lines.reduce((s, l) => s + l.amt, 0)]);
  assert.deepEqual(view('2027-01-06', [cashback]), [['Cashback', 500, 0]]);
  assert.deepEqual(view('2027-01-07', [batal]), [['Batal: Cashback', -500, 0]]);
});

test('Salin jurnal dan pembukuan Excel: akun 4201, seimbang, untung sama dengan Laporan', () => {
  assert.deepEqual(journalRows('2027-01-05', [bunga], wallets, []).map((x) => [x.code, x.account, x.debit, x.credit]), [[1201, 'Superbank', 80, 0], [4201, 'Pendapatan Lain-lain', 0, 80]]);
  const all = [j('2027-01-01', 'opening', openingLines('sb', 19_000)), bunga, cashback, batal];
  const b = buildBook('2027-01', all, wallets, '2027-02-02');
  assert.equal(b.net, monthReport('2027-01', [], all).netProfit);
  assert.equal(b.assets, b.equity);
  assert.deepEqual(bookWarnings(b, [], false), []);
});

test('saldo asli: kosong, sama, atau lebih kecil ditolak', () => {
  assert.match(incomeError('', 19_000), /Isi saldo/);
  assert.match(incomeError('19000', 19_000), /sudah sama/);
  assert.match(incomeError('18000', 19_000), /bukan bunga/);
  assert.equal(incomeError('19080', 19_000), null);
});

const t = { kind: 'transfer', nominal: 100_000, admin: 5_000, cut: false, fee: 2_500, walletId: 'sb', cashback: 500 };
const saleOf = (x) => {
  const m = trxMoney(x);
  return { id: 's', items: [{ productId: 'trx_transfer', name: 'Transfer', type: 'service', price: x.admin + m.cashback, cost: x.fee, qty: 1 }], total: m.income, profit: m.profit, paymentMethod: x.debtor ? 'debt' : 'cash', debtor: x.debtor, voided: false, day: '2027-01-05', clientCreatedAt: new Date(2027, 0, 5, 12).getTime(), trx: { ...x, platform: 'QRIS', walletName: 'Superbank', pair: '' }, journal: trxLines(x) };
};

test('cashback transfer: masuk dompet pengirim, menambah untung, tagihan pelanggan tetap', () => {
  const m = trxMoney(t);
  assert.deepEqual([m.customerPays, m.customerGets, m.wallet, m.profit], [105_000, 100_000, -102_000, 3_000]);
  assert.ok(isBalanced(trxLines(t)));
  for (const x of [{ cut: true }, { adminTo: 'cash' }, { discount: 1_000 }, { debtor: 'Budi' }]) assert.ok(isBalanced(trxLines({ ...t, ...x })));
  assert.equal(trxMoney({ ...t, kind: 'withdraw' }).cashback, 0);
  // Cashback datang sesudah uangnya keluar: saldo tetap harus cukup untuk nominal + biaya.
  assert.equal(shortage(t, { name: 'Superbank', balance: 102_400 }, undefined)?.balance, 102_400);
  assert.match(validateTrx({ ...t, cashback: 100_000 }, QRIS), /Cashback/);
});

test('cashback transfer: laporan, batal, bon, dan laba yang ditahan', () => {
  const s = saleOf(t);
  const jual = j('2027-01-05', 'sale', s.journal, { ref: 's', meta: { trx: 'transfer' } });
  const r = monthReport('2027-01', [s], [jual]);
  assert.deepEqual([r.revenue, r.expense, r.netProfit, r.income], [5_500, 2_500, 3_000, 0]);
  const late = j('2027-01-06', 'void', reverseLines(s.journal), { ref: 's', meta: { of: '2027-01-05', late: true, trx: 'transfer' } });
  assert.equal(monthReport('2027-01', [{ ...s, voided: true }], [jual, late]).netProfit, 0);
  const bon = saleOf({ ...t, debtor: 'Budi' });
  assert.equal(owedOf(bon), 105_000);
  assert.equal(unpaidIn('2027-01', [{ sale: bon, remaining: 105_000 }]), 2_500);
});

test('tujuan QRIS: biaya 0 kecuali pernah diisi, admin sama dengan bank', () => {
  assert.equal(defaultFee('transfer', wallets[1], QRIS), 0);
  assert.equal(defaultFee('transfer', wallets[1], QRIS, 700), 700);
  assert.equal(adminFor(50_000, QRIS.kind), 5_000);
});
