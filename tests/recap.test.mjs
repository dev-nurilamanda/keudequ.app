import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balancesAt, buildRecap, expenseOn, orderWallets, recapHeader, recapTsv } from '../src/lib/recap.ts';

const W = (id, name, kind, balance, order = 0, active = true) => ({ id, name, kind, balance, order, active, payable: true, source: false, opened: true });
const wallets = [
  W('bsi', 'Bank Syariah Indonesia (BSI)', 'bank', 2_528_000, 1),
  W('dana', 'DANA', 'ewallet', 265_000, 3),
  W('cash', 'Laci tunai', 'cash', 1_528_000, 0),
  W('dg', 'Digipos', 'server', 850_000, 2),
  W('old', 'Dompet lama', 'ewallet', 10_000, 4, false),
];
const J = (at, day, kind, lines) => ({ id: String(at), at, day, kind, note: '', lines, wallets: [] });
const end = new Date(2026, 11, 22, 4).getTime(); // akhir hari usaha 21 Des

test('rekap: urutan dompet Laci → Server → E-wallet → Bank, dompet nonaktif tidak ikut', () => {
  assert.deepEqual(orderWallets(wallets).map((w) => w.id), ['cash', 'dg', 'dana', 'bsi']);
});

test('rekap: saldo dihitung sampai akhir hari usaha, mutasi sesudahnya dikurangi', () => {
  const journals = [
    J(end - 3_600_000, '2026-12-21', 'sale', [{ acc: 'w:cash', amt: 28_000 }, { acc: 'income', amt: -28_000 }]),
    // besok pagi: jual 10.000 tunai & kulakan 100.000 laci → Digipos
    J(end + 5 * 3_600_000, '2026-12-22', 'sale', [{ acc: 'w:cash', amt: 10_000 }, { acc: 'income', amt: -10_000 }]),
    J(end + 6 * 3_600_000, '2026-12-22', 'move', [{ acc: 'w:cash', amt: -100_000 }, { acc: 'w:dg', amt: 100_000 }]),
  ];
  const b = balancesAt(wallets, journals, end);
  assert.deepEqual(b.map((w) => [w.id, w.balance]), [['cash', 1_618_000], ['dg', 750_000], ['dana', 265_000], ['bsi', 2_528_000]]);
});

test('rekap: pengeluaran hari itu, termasuk biaya admin pindah saldo, dikurangi pembatalan', () => {
  const journals = [
    J(1, '2026-12-21', 'expense', [{ acc: 'expense:listrik', amt: 50_000 }, { acc: 'w:cash', amt: -50_000 }]),
    J(2, '2026-12-21', 'move', [{ acc: 'w:cash', amt: -105_000 }, { acc: 'w:bsi', amt: 100_000 }, { acc: 'expense:fee', amt: 5_000 }]),
    J(3, '2026-12-21', 'unexpense', [{ acc: 'expense:listrik', amt: -50_000 }, { acc: 'w:cash', amt: 50_000 }]),
    J(4, '2026-12-20', 'expense', [{ acc: 'expense:sewa', amt: 9_000 }, { acc: 'w:cash', amt: -9_000 }]),
  ];
  assert.equal(expenseOn(journals, '2026-12-21'), 5_000);
});

test('rekap: untung bersih & baris Google Sheet (tab, angka tanpa titik)', () => {
  const r = buildRecap('2026-12-21', { count: 3, revenue: 84_000, profit: 11_040, debt: 28_000 }, 5_000, balancesAt(wallets, [], end));
  assert.equal(r.cost, 72_960);
  assert.equal(r.netProfit, 6_040);
  assert.equal(r.totalCash, 5_171_000);
  assert.deepEqual(recapHeader(r), ['Tanggal', 'Laci tunai', 'Digipos', 'DANA', 'Bank Syariah Indonesia (BSI)', 'Total kas', 'Pendapatan', 'HPP', 'Untung kotor', 'Pengeluaran', 'Untung bersih']);
  assert.equal(recapTsv(r), '21/12/2026\t1528000\t850000\t265000\t2528000\t5171000\t84000\t72960\t11040\t5000\t6040');
  assert.equal(recapTsv(r, true).split('\n').length, 2);
});
