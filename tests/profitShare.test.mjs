import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthReport } from '../src/lib/monthReport.ts';
import { DEFAULT_SHARE, readShare, shareDone, shareErrors, sharePlan, unpaidIn } from '../src/lib/profitShare.ts';
import { moveLines, ownerLines } from '../src/lib/wallets.ts';

const plan = (x, rule = {}) => sharePlan({ ...DEFAULT_SHARE, ...rule }, { net: 0, unpaid: 0, drawn: 0, reserveBalance: null, ...x });
const parts = (p) => [p.capital, p.personal, p.reserve];

test('50/30/20 dari untung yang sudah berupa uang', () => {
  const p = plan({ net: 214_000, unpaid: 14_000 });
  assert.equal(p.base, 200_000);
  assert.deepEqual(parts(p), [100_000, 60_000, 40_000]);
  assert.equal(p.personalDue, 60_000);
});

test('yang sudah diambil memotong jatah; kelebihannya mengurangi modal', () => {
  assert.equal(plan({ net: 200_000, drawn: 25_000 }).personalDue, 35_000);
  const p = plan({ net: 200_000, drawn: 70_000 });
  assert.deepEqual(parts(p), [90_000, 70_000, 40_000]);
  assert.deepEqual([p.personalDue, p.over], [0, 10_000]);
});

test('rugi, nol, atau semuanya masih bon: tidak ada yang dibagi', () => {
  for (const x of [{ net: -5_000 }, { net: 0 }, { net: 10_000, unpaid: 15_000 }]) assert.deepEqual(parts(plan(x)), [0, 0, 0]);
});

test('jumlah bagian selalu pas; sisa pembulatan masuk modal', () => {
  assert.deepEqual(parts(plan({ net: 34_644 })), [17_323, 10_393, 6_928]);
  for (let net = 1; net < 300; net++)
    for (const drawn of [0, 7, 500]) assert.equal(parts(plan({ net, drawn })).reduce((a, b) => a + b, 0), net);
});

test('batas cadangan: kelebihannya jadi modal', () => {
  assert.deepEqual(parts(plan({ net: 200_000, reserveBalance: 290_000 }, { cap: 300_000 })), [130_000, 60_000, 10_000]);
  assert.deepEqual(parts(plan({ net: 200_000, reserveBalance: 400_000 }, { cap: 300_000 })), [140_000, 60_000, 0]);
  assert.equal(plan({ net: 200_000, reserveBalance: 400_000 }).reserve, 40_000);
});

test('aturan rusak atau tidak 100% kembali ke bawaan', () => {
  assert.deepEqual(readShare(undefined), DEFAULT_SHARE);
  assert.deepEqual(readShare({ capital: 50, personal: 50, reserve: 20, cap: -1 }), DEFAULT_SHARE);
  const r = { capital: 100, personal: 0, reserve: 0, reserveTo: 'x', cap: 5 };
  assert.deepEqual(readShare(r), r);
});

test('saldo: dua bagian dari dompet yang sama dihitung bersama', () => {
  const kas = { id: 'cash', name: 'Laci tunai', balance: 90_000 };
  const p = { personalDue: 60_000, reserve: 40_000 };
  assert.deepEqual(shareErrors(p, kas, kas, { id: 'b' }), { reserve: 'Saldo Laci tunai tidak cukup.' });
  assert.deepEqual(shareErrors(p, { ...kas, balance: 100_000 }, { ...kas, balance: 100_000 }, { id: 'b' }), {});
  assert.deepEqual(shareErrors(p, kas, { id: 'b', name: 'B', balance: 40_000 }, { id: 'b' }), { reserve: 'Dompet asal dan cadangan tidak boleh sama.' });
  assert.deepEqual(shareErrors(p), { personal: 'Pilih uangnya diambil dari mana.', reserve: 'Pilih uangnya dipindah dari mana.' });
  assert.deepEqual(shareErrors({ personalDue: 0, reserve: 0 }), {});
});

test('bon: hanya bon yang dibuat bulan itu', () => {
  const bon = (y, m, d, profit) => ({ sale: { clientCreatedAt: new Date(y, m - 1, d, 10).getTime(), profit }, settled: 0, remaining: 50_000 });
  assert.equal(unpaidIn('2027-01', [bon(2026, 12, 31, 5_000), bon(2027, 1, 1, 7_000), bon(2027, 1, 31, 7_000), bon(2027, 2, 1, 9_000)]), 14_000);
});

test('bon: yang ditahan hanya untungnya, cicilan menutup modal dulu', () => {
  const held = (profit, remaining, trx) => unpaidIn('2026-12', [{ sale: { clientCreatedAt: new Date(2026, 11, 30, 10).getTime(), profit, trx }, settled: 0, remaining }]);
  assert.equal(held(2_000, 17_000), 2_000); // modal 15.000 tidak ikut
  assert.equal(plan({ net: 96_000, unpaid: held(2_000, 17_000) }).personal, 28_200);
  assert.equal(held(2_000, 5_000), 2_000); // sudah dicicil 12.000, modal belum tertutup
  assert.equal(held(2_000, 1_500), 1_500);
  assert.equal(held(-500, 10_000), 0); // dijual rugi
  assert.equal(held(5_000, 105_000, { kind: 'transfer', nominal: 100_000 }), 5_000);
  assert.equal(held(5_000, 100_000, { kind: 'transfer', nominal: 100_000, adminTo: 'cash' }), 0); // admin sudah diterima
});

test('sudah dibagi: terbaca dari jurnalnya, dan tidak memotong jatah bulan uangnya diambil', () => {
  const at = new Date(2027, 1, 2, 10).getTime();
  const j = (id, kind, lines, meta) => ({ id, day: '2027-02-02', at, kind, note: '', lines, wallets: [], meta });
  const meta = { share: '2027-01', kept: 100_000 };
  const list = [
    j('a', 'drawing', ownerLines('drawing', 'cash', 60_000), meta),
    j('b', 'move', moveLines('cash', 'r', 40_000), meta),
    j('c', 'drawing', ownerLines('drawing', 'cash', 5_000)),
  ];
  assert.deepEqual(shareDone('2027-01', list), { at, personal: 60_000, reserve: 40_000, capital: 100_000 });
  assert.equal(shareDone('2027-02', list), null);
  const r = monthReport('2027-02', [], list);
  assert.deepEqual([r.drawn, r.drawnShare, r.netProfit], [5_000, 60_000, 0]);
});
