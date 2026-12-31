import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthReport } from '../src/lib/monthReport.ts';
import { DEFAULT_SHARE, borrowed, changePercents, percentsFor, personalQuota, readShare, roundCash, shareDone, shareErrors, sharePlan, unpaidIn } from '../src/lib/profitShare.ts';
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

test('dari laci dibulatkan ke bawah ke 1.000, sisanya jadi modal; dari rekening tetap pas', () => {
  const p = plan({ net: 134_321, drawn: 33_000 }); // jatah 40.296, cadangan 26.864
  assert.deepEqual([p.personalDue, p.reserve, p.capital], [7_296, 26_864, 67_161]);
  const show = (c) => { const r = roundCash(p, c); return [r.personalDue, r.reserve, r.capital]; };
  assert.deepEqual(show({ personal: true, reserve: true }), [7_000, 26_000, 68_321]);
  assert.deepEqual(show({ personal: true, reserve: false }), [7_000, 26_864, 67_457]);
  assert.deepEqual(roundCash(p, { personal: false, reserve: false }), p);
  for (let net = 1; net < 9_000; net += 37)
    for (const drawn of [0, 700]) {
      const r = roundCash(plan({ net, drawn }), { personal: true, reserve: true });
      assert.equal(parts(r).reduce((a, b) => a + b, 0), net);
      assert.ok(r.personalDue % 1000 === 0 && r.reserve % 1000 === 0 && r.personal - r.personalDue === drawn);
    }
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

test('persen baru mulai bulan depan; bulan ini dan bulan lalu tetap', () => {
  const pct = (capital, personal, reserve) => ({ capital, personal, reserve });
  const rule = { ...pct(50, 35, 15), reserveTo: 'b', cap: 0 };
  const jan = changePercents(rule, pct(50, 40, 10), '2027-01');
  assert.deepEqual(percentsFor(jan, '2026-12'), pct(50, 35, 15));
  assert.deepEqual(percentsFor(jan, '2027-01'), pct(50, 35, 15));
  assert.deepEqual(percentsFor(jan, '2027-02'), pct(50, 40, 10));
  assert.equal(jan.reserveTo, 'b');
  // Diganti lagi di bulan yang sama: hanya yang terakhir; dikembalikan = tidak ada rencana.
  assert.deepEqual(changePercents(jan, pct(60, 30, 10), '2027-01').steps, [{ from: '2027-02', ...pct(60, 30, 10) }]);
  assert.deepEqual(changePercents(jan, pct(50, 35, 15), '2027-01'), rule);
  // Februari mengganti lagi: Januari yang belum dibagi tidak bergeser.
  const feb = changePercents(jan, pct(70, 20, 10), '2027-02');
  assert.deepEqual(['2027-01', '2027-02', '2027-03'].map((m) => percentsFor(feb, m).personal), [35, 40, 20]);
  assert.deepEqual(readShare(JSON.parse(JSON.stringify(feb))), feb);
  assert.equal(changePercents(rule, pct(40, 40, 20), '2026-12').steps[0].from, '2027-01');
  // Rencana rusak dibuang, persen dasarnya tetap.
  assert.deepEqual(readShare({ ...rule, steps: [null, { from: 'x', ...pct(50, 40, 10) }, { from: '2027-02', ...pct(50, 50, 50) }] }), rule);
});

test('ambil darurat: lebihnya memotong jatah bulan depan, bukan dihitung dua kali', () => {
  const p = { capital: 50, personal: 40, reserve: 10 };
  const draw = (day, amount, meta) => ({ id: day, day, at: Date.parse(`${day}T10:00:00+07:00`), kind: 'drawing', note: '', lines: ownerLines('drawing', 'cash', amount), wallets: ['cash'], ...(meta ? { meta } : {}) });
  const js = [draw('2027-01-05', 25_000), draw('2027-01-20', 22_000, { next: '2027-02', nextAmt: 7_000 })];
  const r = monthReport('2027-01', [], js);
  assert.deepEqual([r.drawn, r.drawnNext], [47_000, 7_000]);
  assert.deepEqual(personalQuota(p, { net: 100_000, unpaid: 0, drawn: r.drawn - r.drawnNext }), { quota: 40_000, drawn: 40_000, left: 0 });
  assert.equal(borrowed('2027-02', js), 7_000);
  assert.equal(borrowed('2027-01', js), 0);
  assert.equal(monthReport('2027-02', [], js).drawnNext, 0);
  assert.deepEqual(personalQuota(p, { net: 50_000, unpaid: 0, drawn: borrowed('2027-02', js) }), { quota: 20_000, drawn: 7_000, left: 13_000 });
  assert.deepEqual(personalQuota(p, { net: 10_000, unpaid: 0, drawn: 7_000 }), { quota: 4_000, drawn: 7_000, left: 0 });
  assert.deepEqual(personalQuota(p, { net: -5_000, unpaid: 0, drawn: 0 }), { quota: 0, drawn: 0, left: 0 });
});
