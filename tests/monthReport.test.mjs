import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthRange, shiftMonth } from '../src/lib/day.ts';
import { expenseLines, unexpenseLines } from '../src/lib/expenses.ts';
import { summarize } from '../src/lib/ledger.ts';
import { drawnState, monthReport, shares } from '../src/lib/monthReport.ts';
import { buildRecap } from '../src/lib/recap.ts';
import { countLines, moveLines, ownerLines } from '../src/lib/wallets.ts';

const at = (m, d, h) => new Date(2026, m - 1, d, h).getTime();
const sale = (t, price, cost, x = {}) => ({ items: [{ productId: 'p', name: 'Voucher', type: 'goods', price, cost, qty: 1 }], total: price, paymentMethod: 'cash', voided: false, clientCreatedAt: t, ...x });
const trx = (t, kind, admin, fee = 0) => sale(t, admin, fee, { trx: { kind, nominal: 100_000, admin, cut: false, fee, walletId: 'bsi', walletName: 'BSI' } });
let n = 0;
const j = (day, kind, lines, x = {}) => ({ id: `j${++n}`, day, at: at(12, Number(day.slice(8)), 12) + n, kind, note: '', lines, wallets: [], ...x });
const sum = (l) => l.reduce((s, p) => s + p.amount, 0);

const listrik = j('2026-12-22', 'expense', expenseLines('listrik', 'cash', 20_000), { meta: { cat: 'Listrik' } });
const salah = j('2026-12-22', 'expense', expenseLines('sewa', 'cash', 90_000), { meta: { cat: 'Sewa kios' } });
const sales = [
  sale(at(12, 22, 10), 20_000, 15_000),
  sale(at(12, 22, 11), 50_000, 10_000, { voided: true }),
  trx(at(12, 23, 9), 'withdraw', 10_000),
  trx(at(12, 26, 9), 'transfer', 5_000, 2_500),
  sale(at(11, 30, 10), 999_000, 1),
  sale(at(12, 1, 2), 888_000, 1), // 1 Des 02.00 = hari pembukuan 30 Nov (batas lama 04.00)
];
const journals = [
  listrik,
  salah,
  j('2026-12-23', 'unexpense', unexpenseLines(salah), { ref: salah.id, meta: { cat: 'Sewa kios' } }),
  j('2026-12-23', 'move', moveLines('cash', 'bsi', 100_000, 3_000)),
  j('2026-12-26', 'move', countLines(-1_000), { meta: { act: 'count', counted: 0 } }),
  j('2026-12-26', 'drawing', ownerLines('drawing', 'cash', 4_000)),
  j('2026-12-26', 'expense', expenseLines('x1', 'cash', 500), { meta: { cat: 'Air galon' } }),
];

test('bulan: rincian sama dengan totalnya, bulan lain dan yang batal tidak ikut', () => {
  const r = monthReport('2026-12', sales, journals);
  assert.equal(r.revenue, 35_000);
  assert.equal(r.cost, 15_000);
  assert.equal(r.expense, 20_000 + 3_000 + 2_500 + 500);
  assert.equal(r.drawerDiff, -1_000);
  assert.equal(r.netProfit, 35_000 - 15_000 - 26_000 - 1_000);
  assert.equal(r.drawn, 4_000);
  assert.deepEqual(r.sources.map((p) => [p.name, p.amount]), [['Tarik tunai', 10_000], ['Penjualan produk', 5_000], ['Transfer', 5_000]]);
  assert.deepEqual(r.expenses.map((p) => [p.name, p.amount]), [['Listrik', 20_000], ['Biaya admin', 3_000], ['Biaya bank transfer', 2_500], ['Air galon', 500]]);
  assert.equal(sum(r.sources), r.revenue - r.cost);
  assert.equal(sum(r.expenses), r.expense);
});

test('bulan: untung sebulan = jumlah untung di layar Hari', () => {
  const r = monthReport('2026-12', sales, journals);
  assert.deepEqual(r.days.map((d) => d.day), ['2026-12-26', '2026-12-23', '2026-12-22']);
  assert.equal(r.days.reduce((s, d) => s + d.net, 0), r.netProfit);
  const d26 = buildRecap('2026-12-26', sales.filter((s) => s.clientCreatedAt >= at(12, 26, 0)), journals, []);
  assert.equal(r.days[0].net, d26.netProfit);
  // Jumlah transaksi = hitungan di tab Penjualan: yang batal, pelunasan, dan pengeluaran tidak ikut.
  const inMonth = sales.filter((s) => s.clientCreatedAt >= at(12, 1, 4));
  assert.equal(r.days[0].count, summarize(sales.filter((s) => s.clientCreatedAt >= at(12, 26, 0))).count);
  assert.equal(r.days.reduce((s, d) => s + d.count, 0), summarize(inMonth).count);
  assert.ok(summarize(inMonth).count < inMonth.length, 'contoh harus memuat transaksi batal');
});

test('bulan kosong: semua nol, tanpa baris', () => {
  assert.deepEqual(monthReport('2027-01', sales, journals), { revenue: 0, cost: 0, expense: 0, drawerDiff: 0, income: 0, netProfit: 0, lateNet: 0, drawn: 0, drawnShare: 0, drawnNext: 0, sources: [], incomes: [], expenses: [], days: [] });
});

test('persen selalu berjumlah 100; tidak ditampilkan bila ada yang minus', () => {
  assert.deepEqual(shares([{ amount: 25 }, { amount: 12 }, { amount: 8 }]), [55, 27, 18]);
  assert.equal(shares([{ amount: 1 }, { amount: 1 }, { amount: 1 }]).reduce((a, b) => a + b), 100);
  assert.equal(shares([{ amount: 5 }, { amount: -1 }]), null);
  assert.equal(shares([]), null);
});

test('ambil pribadi: di dalam untung atau memakan modal', () => {
  assert.deepEqual(drawnState(120_000, 190_000), { over: false, amount: 70_000, ratio: 120 / 190 });
  assert.deepEqual(drawnState(220_000, 190_000), { over: true, amount: 30_000, ratio: 1 });
  assert.deepEqual(drawnState(5_000, -2_000), { over: true, amount: 5_000, ratio: 1 });
  assert.deepEqual(drawnState(0, 0), { over: false, amount: 0, ratio: 0 });
});

test('rentang bulan: batas hari lama 04.00, sejak 26 Des 2026 00.00', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.deepEqual(monthRange('2026-12'), { from: at(12, 1, 4), to: new Date(2027, 0, 1, 0).getTime() });
});
