import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBook } from '../src/lib/books.ts';
import { asBooked, dayLock, lastVoid } from '../src/lib/closing.ts';
import { backAt } from '../src/lib/day.ts';
import { summarize } from '../src/lib/ledger.ts';
import { monthReport } from '../src/lib/monthReport.ts';
import { buildRecap } from '../src/lib/recap.ts';
import { trxLines } from '../src/lib/transfer.ts';
import { reverseLines, saleLines } from '../src/lib/wallets.ts';

const w = (id, name, kind, code, order) => ({ id, name, kind, code, order, payable: true, source: true, opened: true, active: true, balance: 0 });
const wallets = [w('cash', 'Tunai', 'cash', 1101, 0), w('bsi', 'BSI', 'bank', 1201, 1), w('srv', 'Server Contoh', 'server', 1401, 2)];
const at = (day) => new Date(...day.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)), 12).getTime();

/** Kios kecil: sale() dan toggle() menulis jurnal yang sama dengan sales.ts. */
function kios() {
  const sales = [];
  const journals = [];
  const post = (day, kind, lines, x) => journals.push({ id: `j${journals.length + 100}`, day, at: at(day) + journals.length, kind, note: '', lines, wallets: [], ...x });
  const put = (day, s, lines, trx) => {
    const sale = { id: `s${sales.length}`, day, voided: false, clientCreatedAt: at(day), journal: lines, ...s, ...(trx ? { trx } : {}) };
    sales.push(sale);
    post(day, 'sale', lines, { ref: sale.id, ...(trx ? { meta: { trx: trx.kind } } : {}) });
    return sale;
  };
  return {
    sales,
    journals,
    sale(day, price, cost, x = {}) {
      const s = { items: [{ productId: 'p', name: 'Pulsa', type: 'digital', price: price + (x.discount ?? 0), cost, qty: 1, source: 'Server Contoh' }], total: price, profit: price - cost, paymentMethod: 'cash', ...x };
      return put(day, s, saleLines(s, wallets));
    },
    trx(day, kind, admin, fee) {
      const t = { kind, nominal: 100_000, admin, cut: false, fee, walletId: 'bsi' };
      return put(day, { items: [{ productId: '', name: kind, type: 'digital', price: admin, cost: fee, qty: 1 }], total: admin, profit: admin - fee, paymentMethod: 'cash' }, trxLines(t), t);
    },
    toggle(s, day, of = s.day) {
      s.voided = !s.voided;
      post(day, s.voided ? 'void' : 'unvoid', s.voided ? reverseLines(s.journal) : s.journal, { ref: s.id, meta: { ...(of ? { of } : {}), ...(s.trx ? { trx: s.trx.kind } : {}) } });
    },
    /** Pilihan hari (#116): `back` = masuk hari penjualannya, tidak = masuk hari ini. */
    pick(s, day, back) {
      s.voided = !s.voided;
      const past = s.day < day;
      const on = back ? s.day : day;
      const now = at(day) + journals.length;
      post(on, s.voided ? 'void' : 'unvoid', s.voided ? reverseLines(s.journal) : s.journal, { at: back && past ? backAt(s.day, now) : now, ref: s.id, meta: { of: s.day, ...(past ? (back ? { done: now } : { late: true }) : {}) } });
    },
    report: (m) => monthReport(m, sales.filter((s) => s.day.startsWith(m)), journals),
  };
}

/** Laporan = pembukuan Excel, dan jumlah hari = bulan, untuk tiap bulan. */
function consistent(k, months) {
  for (const m of months) {
    const r = k.report(m);
    const b = buildBook(m, k.journals, wallets, '2027-12-31');
    const book = b ? [b.revenue, b.net] : [0, 0];
    assert.deepEqual([r.revenue, r.netProfit], book, m);
    assert.equal(r.days.reduce((s, d) => s + d.net, 0), r.netProfit, m);
    assert.equal(r.sources.reduce((s, p) => s + p.amount, 0), r.revenue - r.cost, m);
    assert.equal(r.expenses.reduce((s, p) => s + p.amount, 0), r.expense, m);
    // Layar Hari menghitung sendiri dari jurnal sejak hari itu.
    for (const d of r.days) {
      const since = k.journals.filter((j) => j.day >= d.day);
      const list = asBooked(m, k.sales.filter((s) => s.day === d.day), since);
      const c = buildRecap(d.day, list, since, []);
      assert.equal(c.netProfit, d.net, d.day);
      assert.equal(summarize(list).count, d.count, d.day);
    }
  }
}

test('batal di bulan berbeda: bulan lama tetap, koreksinya di bulan pembatalan', () => {
  const k = kios();
  k.sale('2026-12-28', 100_000, 2_000);
  const salah = k.sale('2026-12-30', 12_000, 10_000);
  k.sale('2027-01-04', 7_000, 5_000);
  const before = k.report('2026-12');
  k.toggle(salah, '2027-01-05');
  assert.deepEqual(k.report('2026-12'), before);
  const jan = k.report('2027-01');
  assert.equal(jan.netProfit, 2_000 - 2_000);
  assert.equal(jan.lateNet, -2_000);
  assert.deepEqual(jan.days.map((d) => [d.day, d.net, d.count]), [['2027-01-05', -2_000, 0], ['2027-01-04', 2_000, 1]]);
  consistent(k, ['2026-12', '2027-01']);
});

test('batal di bulan yang sama: tidak dihitung, tanpa koreksi', () => {
  const k = kios();
  const s = k.sale('2026-12-28', 12_000, 10_000);
  k.toggle(s, '2026-12-31');
  assert.equal(k.report('2026-12').netProfit, 0);
  assert.equal(k.report('2026-12').lateNet, 0);
  assert.deepEqual(k.report('2026-12').days, []);
});

test('batal lalu pulih melewati bulan: tiap bulan memakai status akhir bulannya', () => {
  const k = kios();
  const a = k.sale('2026-12-28', 12_000, 10_000);
  const b = k.sale('2026-12-28', 30_000, 25_000);
  k.toggle(a, '2027-01-05');
  k.toggle(a, '2027-01-05'); // salah pencet: Januari kembali nol
  k.toggle(b, '2026-12-29');
  k.toggle(b, '2027-02-01'); // batal Desember, pulih Februari
  assert.deepEqual([a.voided, b.voided], [false, false]);
  assert.deepEqual(['2026-12', '2027-01', '2027-02'].map((m) => k.report(m).netProfit), [2_000, 0, 5_000]);
  consistent(k, ['2026-12', '2027-02']);
  k.toggle(b, '2027-02-02');
  k.toggle(a, '2027-02-03');
  assert.deepEqual(['2026-12', '2027-01', '2027-02'].map((m) => k.report(m).netProfit), [2_000, 0, -2_000]);
});

test('transfer, tarik tunai, diskon, dan bon dikoreksi di kelompoknya', () => {
  const k = kios();
  const list = [
    k.trx('2026-12-30', 'transfer', 5_000, 2_500),
    k.trx('2026-12-30', 'withdraw', 10_000, 0),
    k.sale('2026-12-30', 11_000, 9_000, { discount: 1_000 }),
    k.sale('2026-12-31', 20_000, 17_000, { paymentMethod: 'debt', debtor: 'Budi' }),
  ];
  const dec = k.report('2026-12');
  for (const s of list) k.toggle(s, '2027-01-02');
  assert.deepEqual(k.report('2026-12'), dec);
  const jan = k.report('2027-01');
  assert.equal(jan.netProfit, -dec.netProfit);
  assert.deepEqual([jan.revenue, jan.cost, jan.expense], [-dec.revenue, -dec.cost, -dec.expense]);
  consistent(k, ['2026-12', '2027-01']);
});

test('pembatalan dari versi lama (tanpa `of`) tetap dikoreksi di Laporan bulan', () => {
  const k = kios();
  const s = k.sale('2026-12-30', 12_000, 10_000);
  const t = k.sale('2027-01-03', 9_000, 8_000);
  k.toggle(s, '2027-01-05', null);
  k.toggle(t, '2027-01-05', null);
  assert.equal(k.report('2026-12').netProfit, 2_000);
  assert.equal(k.report('2027-01').netProfit, -2_000);
});

test('penjualan lama tanpa jurnal memakai status sekarang', () => {
  const s = { id: 'x', voided: true };
  assert.equal(asBooked('2026-12', [s], [])[0].voided, true);
});

test('batal masuk hari transaksi: hari itu bersih, hari pembatalannya tidak tersentuh, walau beda bulan', () => {
  const k = kios();
  const salah = k.sale('2026-12-31', 17_000, 14_500);
  k.sale('2027-01-01', 7_000, 5_000);
  k.pick(salah, '2027-01-01', true);
  assert.deepEqual(k.report('2026-12').days, []);
  assert.equal(k.report('2027-01').netProfit, 2_000);
  assert.equal(k.report('2027-01').lateNet, 0);
  assert.ok(k.journals.at(-1).at < at('2027-01-01') - 12 * 3_600_000);
  assert.deepEqual(lastVoid(k.journals.filter((j) => j.ref === salah.id), salah.day), { day: '2026-12-31', late: false });
  k.pick(salah, '2027-01-03', true);
  assert.equal(k.report('2026-12').netProfit, 2_500);
  k.pick(salah, '2027-01-09', true);
  assert.equal(k.report('2026-12').netProfit, 0);
  consistent(k, ['2026-12', '2027-01']);
});

test('batal masuk hari ini: hari transaksi tetap, koreksinya hari ini, walau bulannya sama', () => {
  const k = kios();
  const s = k.sale('2026-12-28', 12_000, 10_000);
  k.sale('2026-12-30', 9_000, 8_000);
  k.pick(s, '2026-12-30', false);
  assert.deepEqual(k.report('2026-12').days.map((d) => [d.day, d.net, d.count]), [['2026-12-30', -1_000, 1], ['2026-12-28', 2_000, 1]]);
  assert.equal(lastVoid(k.journals.filter((j) => j.ref === s.id), s.day).late, true);
  consistent(k, ['2026-12']);
  k.pick(s, '2026-12-31', false);
  assert.equal(k.report('2026-12').netProfit, 3_000);
  consistent(k, ['2026-12']);
});

test('batal di hari transaksi, dipulihkan sesudah laba dibagi: bulan lama tetap', () => {
  const k = kios();
  const s = k.sale('2026-12-31', 12_000, 10_000);
  k.pick(s, '2027-01-01', true);
  k.pick(s, '2027-01-05', false);
  assert.equal(k.report('2026-12').netProfit, 0);
  assert.equal(k.report('2027-01').netProfit, 2_000);
  consistent(k, ['2026-12', '2027-01']);
});

test('hari lama terkunci sesudah laba bulannya dibagi; belum tahu = belum boleh', () => {
  const lock = (day, journals, sure) => dayLock(day, '2027-01-02', { journals, sure });
  assert.equal(lock('2027-01-01', null, false), 'open');
  assert.equal(lock('2026-12-31', [], true), 'open');
  assert.equal(lock('2026-12-31', [], false), 'unsure');
  assert.equal(lock('2026-12-31', null, false), 'unsure');
  assert.equal(lock('2026-12-31', [{ id: 'x' }], false), 'locked');
});
