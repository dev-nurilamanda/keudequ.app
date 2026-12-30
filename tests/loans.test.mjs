import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBook } from '../src/lib/books.ts';
import { historyEvents } from '../src/lib/history.ts';
import { journalRows } from '../src/lib/journalSheet.ts';
import { lateLoans, lendLines, lentAt, openLoans, paidLoans, readLoans, repayLines, validateLoan, validateRepay } from '../src/lib/loans.ts';
import { drawerFlow, expenseOn, totalAssets } from '../src/lib/recap.ts';
import { isBalanced, openingLines, walletDeltas } from '../src/lib/wallets.ts';

const DAY = '2026-12-30';
const wallets = [
  { id: 'cash', name: 'Laci tunai', kind: 'cash', order: 0, code: 1101, active: true },
  { id: 'dana', name: 'DANA', kind: 'ewallet', order: 1, code: 1301, active: true },
];

function book() {
  const journals = [];
  const post = (at, act, ref, lines, meta = {}, day = DAY) => {
    assert.ok(isBalanced(lines));
    journals.push({ id: `j${String(journals.length).padStart(3, '0')}`, day, at, kind: act ? 'move' : 'opening', note: act ? 'Beli obat' : '', ref, lines, wallets: Object.keys(walletDeltas(lines)), meta: act ? { act, ...meta } : undefined, by: 'o' });
  };
  post(1, null, undefined, openingLines('cash', 500_000));
  const bal = (id) => journals.reduce((s, j) => s + (walletDeltas(j.lines)[id] ?? 0), 0);
  const assets = () => totalAssets(wallets.map((w) => ({ balance: bal(w.id) })), lentAt(journals, Infinity));
  const loans = () => readLoans(journals);
  return { journals, post, bal, assets, loans };
}

test('pinjam, cicil, lunas: harta tetap, untung tidak tersentuh, sisa benar', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 100_000), { who: 'Ayah', due: '2027-01-10' });
  assert.equal(k.bal('cash'), 400_000);
  assert.equal(k.assets(), 500_000);
  k.post(20, 'repay', 'a', repayLines('dana', 40_000), { who: 'Ayah' });
  let [l] = openLoans(k.loans());
  assert.deepEqual([l.who, l.why, l.amount, l.paid, l.left, l.at, l.due], ['Ayah', 'Beli obat', 100_000, 40_000, 60_000, 10, '2027-01-10']);
  assert.deepEqual(l.steps.map((s) => [s.act, s.amount, s.walletId]), [['repay', 40_000, 'dana'], ['lend', 100_000, 'cash']]);
  k.post(30, 'repay', 'a', repayLines('cash', 60_000), { who: 'Ayah' });
  assert.equal(openLoans(k.loans()).length, 0);
  [l] = paidLoans(k.loans());
  assert.equal(l.left, 0);
  assert.equal(k.assets(), 500_000);
  assert.equal(expenseOn(k.journals, DAY), 0);
  assert.deepEqual(new Set(k.journals.flatMap((j) => j.lines.map((x) => x.acc))), new Set(['w:cash', 'equity', 'lent', 'w:dana']));
});

test('batal membalik pinjaman dan cicilannya, tiap dompet kembali seperti semula', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 100_000), { who: 'Ayah', due: '2027-01-10' });
  k.post(20, 'repay', 'a', repayLines('dana', 40_000));
  k.post(30, 'unlend', 'a', k.loans()[0].undo);
  assert.deepEqual([k.bal('cash'), k.bal('dana'), lentAt(k.journals, Infinity), k.loans().length], [500_000, 0, 0, 0]);
});

test('piutang akhir hari tidak berubah oleh pembayaran sesudahnya', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 100_000), { who: 'Ayah', due: '2027-01-10' });
  k.post(500, 'repay', 'a', repayLines('cash', 100_000));
  assert.deepEqual([lentAt(k.journals, 10), lentAt(k.journals, 100), lentAt(k.journals, 1000)], [0, 100_000, 0]);
});

test('yang lewat janji di atas; janji hari ini belum lewat', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 1), { who: 'A', due: '2027-01-10' });
  k.post(11, 'lend', 'b', lendLines('cash', 2), { who: 'B', due: '2026-12-27' });
  k.post(12, 'lend', 'c', lendLines('cash', 3), { who: 'C', due: DAY });
  assert.deepEqual(openLoans(k.loans()).map((l) => l.who), ['B', 'C', 'A']);
  assert.equal(lateLoans(k.loans(), DAY), 1);
});

test('isian: semua wajib, tidak melebihi saldo, bayar tidak melebihi sisa', () => {
  const w = { name: 'Laci tunai', balance: 100_000 };
  const ok = { who: 'Ayah', why: 'Obat', due: '2027-01-10', amount: 100_000 };
  assert.equal(validateLoan(ok, w), null);
  for (const bad of [{ who: ' ' }, { why: '\n' }, { due: '' }, { amount: 0 }, { amount: 100_001 }]) assert.ok(validateLoan({ ...ok, ...bad }, w), JSON.stringify(bad));
  assert.ok(validateLoan(ok, undefined));
  assert.equal(validateRepay(60_000, 60_000, w), null);
  assert.match(validateRepay(60_000, 60_001, w), /lebih besar/);
  assert.ok(validateRepay(60_000, 0, w));
});

test('Salin jurnal dan pembukuan: akun 1502, seimbang, tanpa nama peminjam', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 100_000), { who: 'Ayah', due: '2027-01-10' });
  k.post(20, 'repay', 'a', repayLines('cash', 40_000), { who: 'Ayah' });
  const rows = journalRows(DAY, k.journals, wallets, []);
  assert.deepEqual(rows.filter((r) => r.code === 1502).map((r) => [r.account, r.debit, r.credit]), [['Piutang Lain-lain', 100_000, 0], ['Piutang Lain-lain', 0, 40_000]]);
  assert.ok(!JSON.stringify(rows).includes('Ayah'));
  const b = buildBook('2026-12', k.journals, wallets, DAY);
  assert.deepEqual([b.assets, b.equity, b.net + 0], [500_000, 500_000, 0]);
  assert.equal(b.accounts.find((a) => a.code === 1502).close, 60_000);
  // Uang keluar laci tetap uang keluar, bukan selisih.
  assert.equal(drawerFlow(k.journals, DAY, k.bal('cash')).out, 100_000);
});

test('Riwayat: tampil untuk pemilik, tersembunyi untuk kasir', () => {
  const k = book();
  k.post(10, 'lend', 'a', lendLines('cash', 100_000), { who: 'Ayah', due: '2027-01-10' });
  k.post(20, 'repay', 'a', repayLines('dana', 40_000), { who: 'Ayah' });
  k.post(30, 'unlend', 'a', k.loans()[0].undo, { who: 'Ayah' });
  const view = (isOwner) => historyEvents({ day: DAY, journals: k.journals.slice(1), sales: [], bons: null, wallets, isOwner, ownerUid: 'o' });
  assert.deepEqual(view(true).map((e) => [e.title, e.amount]).reverse(), [['Dipinjamkan ke Ayah', -100_000], ['Ayah membayar kembali', 40_000], ['Batal: Dipinjamkan ke Ayah', 60_000]]);
  assert.equal(view(true)[0].lines.find((l) => l.account === 'Piutang Lain-lain').amt, -60_000);
  assert.equal(view(false).length, 0);
});
