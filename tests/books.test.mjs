import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookSheets, bookWarnings, buildBook } from '../src/lib/books.ts';
import { expenseLines, unexpenseLines } from '../src/lib/expenses.ts';
import { monthReport } from '../src/lib/monthReport.ts';
import { countLines, isBalanced, moveLines, openingLines, ownerLines, reverseLines, saleLines, settleLines } from '../src/lib/wallets.ts';
import { excelDate, xlsx } from '../src/lib/xlsx.ts';

const w = (id, name, kind, code, order) => ({ id, name, kind, code, order, payable: true, source: true, opened: true, active: true, balance: 0 });
const wallets = [w('cash', 'Tunai', 'cash', 1101, 0), w('bsi', 'BSI', 'bank', 1201, 1), w('srv', 'Server Contoh', 'server', 1401, 2), w('rak', 'Persediaan', 'goods', 1601, 3)];
let n = 0;
const at = (day, h = 12) => new Date(...day.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)), h).getTime();
const j = (day, kind, lines, x = {}) => {
  assert.ok(isBalanced(lines));
  return { id: `j${++n}`, day, at: at(day), kind, note: '', lines, wallets: [], ...x };
};
const sale = (day, price, cost, x = {}) => ({ items: [{ productId: 'p', name: 'Pulsa', type: 'digital', price, cost, qty: 1, source: 'Server Contoh' }], total: price, paymentMethod: 'cash', voided: false, clientCreatedAt: at(day), ...x });
const sell = (s, day) => j(day, 'sale', saleLines(s, wallets));

const nov = sale('2027-01-05', 12_000, 10_000);
const feb = [sale('2027-02-01', 24_000, 20_300), sale('2027-02-02', 7_000, 5_500, { paymentMethod: 'debt', debtor: 'Rahasia' }), sale('2027-02-02', 50_000, 40_000, { voided: true })];
const listrik = j('2027-02-03', 'expense', expenseLines('listrik', 'cash', 20_000), { meta: { cat: 'Listrik <A&B>' } });
const journals = [
  j('2027-01-01', 'opening', openingLines('cash', 500_000)),
  j('2027-01-01', 'opening', openingLines('srv', 300_000)),
  sell(nov, '2027-01-05'),
  j('2027-01-06', 'drawing', ownerLines('drawing', 'cash', 1_000)),
  ...feb.map((s) => sell(s, s.clientCreatedAt < at('2027-02-02') ? '2027-02-01' : '2027-02-02')),
  j('2027-02-02', 'void', reverseLines(saleLines(feb[2], wallets))),
  listrik,
  j('2027-02-04', 'unexpense', unexpenseLines(listrik), { meta: listrik.meta }),
  j('2027-02-04', 'expense', expenseLines('listrik', 'cash', 2_000), { meta: { cat: 'Listrik <A&B>' } }),
  j('2027-02-05', 'move', moveLines('cash', 'bsi', 100_000, 1_500)),
  j('2027-02-06', 'move', settleLines('cash', 5_000), { meta: { act: 'settle' } }),
  j('2027-02-07', 'move', countLines(-1_000), { meta: { act: 'count' } }),
  j('2027-02-08', 'drawing', ownerLines('drawing', 'cash', 4_000)),
  j('2027-02-09', 'capital', ownerLines('capital', 'cash', 50_000)),
  j('2027-03-01', 'capital', ownerLines('capital', 'cash', 999_999)),
];
const book = () => buildBook('2027-02', journals, wallets, '2027-03-05');

test('pembukuan: seimbang, dan untungnya sama dengan Laporan > Bulan', () => {
  const b = book();
  const r = monthReport('2027-02', feb, journals);
  assert.equal(b.net, r.netProfit);
  assert.equal(b.revenue, r.revenue);
  assert.equal(b.cost, r.cost);
  assert.equal(b.assets, b.equity);
  for (const k of ['open', 'close']) assert.equal(b.accounts.reduce((s, a) => s + a[k], 0), 0);
  assert.equal(b.until, '2027-02-28');
});

test('pembukuan: saldo awal dari bulan lalu, untung lama jadi Laba Ditahan, bulan depan tidak ikut', () => {
  const by = Object.fromEntries(book().accounts.map((a) => [a.code, a]));
  assert.equal(by[1101].open, 500_000 + 12_000 - 1_000);
  assert.equal(by[3102].open, -2_000);
  assert.equal(by[3201].close, 5_000);
  assert.equal(by[3101].close, -850_000);
  assert.equal(by[4101].open, 0);
  // Saldo akhir tiap dompet = jumlah semua mutasinya.
  const cash = journals.filter((x) => x.day < '2027-03').flatMap((x) => x.lines).filter((l) => l.acc === 'w:cash').reduce((s, l) => s + l.amt, 0);
  assert.equal(by[1101].close, cash);
});

test('pembukuan: nama pengutang tidak ikut', () => {
  assert.ok(!JSON.stringify(bookSheets(book(), 'Kios Contoh')).includes('Rahasia'));
});

test('pembukuan: bulan tanpa jurnal kosong; bulan berjalan berhenti di hari ini', () => {
  assert.equal(buildBook('2026-11', journals, wallets, '2027-03-05'), null);
  const b = buildBook('2027-02', journals, wallets, '2027-02-10');
  assert.equal(b.until, '2027-02-10');
  assert.match(JSON.stringify(bookSheets(b, 'Kios')), /bulan belum selesai/);
});

test('pembukuan: akun tak dikenal tetap ditulis, jadi buku tidak pincang', () => {
  const b = buildBook('2027-02', [...journals, j('2027-02-10', 'move', [{ acc: 'w:hilang', amt: 7 }, { acc: 'aneh', amt: -7 }])], wallets, '2027-03-05');
  assert.equal(b.assets, b.equity);
  assert.ok(b.accounts.some((a) => a.code === 1999) && b.accounts.some((a) => a.code === 6999));
});

test('peringatan: harta minus dan saldo dompet yang berbeda dari jurnalnya', () => {
  const b = book();
  const real = wallets.map((x) => ({ code: x.code, balance: b.accounts.find((a) => a.code === x.code)?.close ?? 0 }));
  assert.deepEqual(bookWarnings(b, real, true), []);
  assert.deepEqual(bookWarnings(b, wallets, false), []);
  assert.equal(bookWarnings(b, wallets, true).length, 1);
  const minus = buildBook('2027-01', [j('2027-01-02', 'drawing', ownerLines('drawing', 'cash', 1))], wallets, '2027-03-05');
  assert.deepEqual(bookWarnings(minus, [], false), ['Kas Tunai minus']);
});

test('berkas Excel: tanda ZIP, tanggal benar, teks aneh tidak merusak XML', () => {
  assert.equal(excelDate('2026-12-30'), 46386);
  const file = xlsx(bookSheets(book(), 'Kios <A&B> "é" \u0001😀'));
  assert.deepEqual([...file.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  const text = Buffer.from(file).toString('utf8');
  assert.ok(text.includes('Kios &lt;A&amp;B&gt; &quot;é&quot; 😀'));
  assert.ok(!text.includes('\u0001😀'));
});
