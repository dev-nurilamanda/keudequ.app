import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unsettleLines } from '../src/lib/bon.ts';
import { expenseLines, unexpenseLines } from '../src/lib/expenses.ts';
import { HISTORY_GROUPS, historyEvents } from '../src/lib/history.ts';
import { journalRows } from '../src/lib/journalSheet.ts';
import { balancesAt, buildRecap } from '../src/lib/recap.ts';
import { trxLines } from '../src/lib/transfer.ts';
import { countLines, moveLines, openingLines, ownerLines, reverseLines, saleLines, settleLines, walletDeltas } from '../src/lib/wallets.ts';

const DAY = '2026-12-21';
const end = new Date(2026, 11, 22, 4).getTime();
const W = (id, name, kind, order) => ({ id, name, kind, order, balance: 0, active: true, payable: true, source: kind === 'server', opened: true });

function shop() {
  const wallets = [W('cash', 'Laci tunai', 'cash', 0), W('bsi', 'Bank Syariah Indonesia (BSI)', 'bank', 1), W('dana', 'DANA', 'ewallet', 2)];
  const journals = [];
  const sales = [];
  let n = 0;
  const post = (kind, lines, extra = {}) => {
    n += 1;
    const j = { id: `j${String(n).padStart(3, '0')}`, day: DAY, at: end - 9e6 + n, kind, note: '', lines, wallets: [], by: 'own', ...extra };
    journals.push(j);
    for (const [id, amt] of Object.entries(walletDeltas(lines))) wallets.find((w) => w.id === id).balance += amt;
    return j;
  };
  const sell = (paymentMethod, extra = {}) => {
    const s = { id: `s${sales.length}`, items: [{ productId: 'p', name: 'Paket', type: 'digital', price: 28_000, cost: 24_320, qty: 1 }], total: 28_000 - (extra.discount ?? 0), profit: 3_680, paymentMethod, voided: false, day: DAY, clientCreatedAt: end - 9e6 + n + 1, pending: false, ...extra };
    s.journal = saleLines(s, wallets);
    sales.push(s);
    post('sale', s.journal, { ref: s.id, note: 'Paket' });
    return s;
  };
  const view = (over = {}) => historyEvents({ day: DAY, journals, sales, bons: { sales: sales.filter((s) => s.paymentMethod === 'debt'), journals }, wallets, isOwner: true, ownerUid: 'own', ...over });
  return { wallets, journals, sales, post, sell, view };
}

/** Hari pertama seperti di catatan Nuril (nama diganti): modal, pindah saldo, tiga penjualan, hitung laci. */
function firstDay() {
  const k = shop();
  k.post('capital', ownerLines('capital', 'cash', 4_000_000), { note: 'Uang pribadi masuk' });
  k.post('capital', ownerLines('capital', 'cash', 5_000));
  k.post('move', moveLines('cash', 'bsi', 2_500_000, 5_000), { meta: { from: 'Laci tunai', to: 'BSI' } });
  k.sell('cash');
  k.sell('account', { accountId: 'bsi', accountName: 'BSI' });
  k.sell('debt', { debtor: 'Budi' });
  k.post('move', countLines(0), { meta: { act: 'count', counted: 1_528_000 } });
  return k;
}

test('riwayat hari pertama: tujuh kejadian, terbaru di atas, angka dan arah uang benar', () => {
  assert.deepEqual(firstDay().view().map((e) => [e.title, e.sub, e.amount, e.tone]), [
    ['Hitung laci', 'selisih 0', 1_528_000, 'flat'],
    ['Paket', 'bon Budi', 28_000, 'debt'],
    ['Paket', 'masuk BSI', 28_000, 'in'],
    ['Paket', 'masuk Kas Tunai', 28_000, 'in'],
    ['Pindah saldo', 'Kas Tunai ke BSI · admin 5.000', 2_500_000, 'flat'],
    ['Tambah modal', 'masuk Kas Tunai', 5_000, 'in'],
    ['Tambah modal', 'masuk Kas Tunai · Uang pribadi masuk', 4_000_000, 'in'],
  ]);
});

test('Laporan: uang pemilik tampil per hari, tidak mengubah untung', () => {
  const k = firstDay();
  k.post('drawing', ownerLines('drawing', 'cash', 50_000));
  k.post('opening', openingLines('dana', 10_000));
  k.post('capital', ownerLines('capital', 'cash', 999), { day: '2026-12-22', at: end + 1 });
  const r = buildRecap(DAY, k.sales, k.journals, balancesAt(k.wallets, k.journals, end));
  assert.deepEqual([r.capital, r.drawn, r.netProfit], [4_015_000, 50_000, 6_040]);
  assert.equal(r.totalMoney, r.capital - r.drawn + (84_000 - 28_000) - 5_000, 'total uang bisa ditelusuri');
});

test('kasir tidak melihat saldo awal, tambah modal, dan ambil pribadi; pemilik melihat semuanya', () => {
  const k = firstDay();
  k.post('drawing', ownerLines('drawing', 'cash', 50_000));
  k.post('opening', openingLines('dana', 10_000));
  assert.equal(k.view().length, 9);
  const cashier = k.view({ isOwner: false });
  assert.equal(cashier.length, 5);
  assert.ok(!JSON.stringify(cashier).match(/modal|Modal|Prive|pribadi|Saldo awal/));
});

test('debit & kredit tiap kejadian seimbang; nama akun dan jumlahnya sama dengan Salin jurnal', () => {
  const k = firstDay();
  k.sell('cash', { discount: 1_000 });
  const t = { nominal: 500_000, admin: 5_000, cut: false, fee: 2_500, walletId: 'bsi', discount: 1_000 };
  k.post('sale', trxLines({ kind: 'transfer', ...t }), { note: 'Transfer 500.000 ke BCA', meta: { trx: 'transfer', to: 'BCA' }, ref: 't1' });
  k.post('sale', trxLines({ kind: 'withdraw', ...t }), { note: 'Tarik tunai 500.000 dari BCA', meta: { trx: 'withdraw', from: 'BCA' }, ref: 't2' });
  k.post('expense', expenseLines('listrik', 'cash', 20_000), { meta: { cat: 'Listrik' }, note: 'Token' });
  k.post('move', countLines(-2_000), { meta: { act: 'count', counted: 1 } });
  k.post('drawing', ownerLines('drawing', 'cash', 50_000));
  const events = k.view();
  const mine = {};
  for (const e of events) {
    assert.equal(e.lines.reduce((a, l) => a + l.amt, 0), 0, e.title);
    assert.ok(e.groups.length && e.groups.every((g) => HISTORY_GROUPS.includes(g)));
    for (const l of e.lines) mine[l.account] = (mine[l.account] ?? 0) + l.amt;
  }
  // Di Sheet, diskon digabung ke akun pendapatannya.
  const net = (o) => { const x = { ...o }; const d = x.Diskon ?? 0; delete x.Diskon; x.Penjualan = (x.Penjualan ?? 0) + (x['Pendapatan Transfer'] ?? 0) + (x['Pendapatan Tarik Tunai'] ?? 0) + d; delete x['Pendapatan Transfer']; delete x['Pendapatan Tarik Tunai']; return x; };
  const sheet = {};
  for (const r of journalRows(DAY, k.journals, k.wallets, k.sales)) sheet[r.account] = (sheet[r.account] ?? 0) + r.debit - r.credit;
  assert.deepEqual(net(mine), net(sheet));
  const tf = events.find((e) => e.title.startsWith('Transfer'));
  assert.deepEqual([tf.sub, tf.amount, tf.tone, tf.icon], ['pendapatan admin', 4_000, 'in', 'transfer']);
  const ex = events.find((e) => e.title === 'Listrik');
  assert.deepEqual([ex.sub, ex.amount, ex.tone], ['dari Kas Tunai · Token', -20_000, 'out']);
  assert.equal(events.find((e) => e.title === 'Hitung laci').sub, 'kurang 2.000');
});

test('batal, pulih, pelunasan, dan batal pengeluaran masing-masing tetap tampil', () => {
  const k = shop();
  const s = k.sell('debt', { debtor: 'Budi' });
  k.post('move', settleLines('cash', 28_000), { ref: s.id, note: 'Budi · Paket', meta: { act: 'settle' } });
  k.post('move', unsettleLines(k.journals, s.id), { ref: s.id, note: 'Budi · Paket', meta: { act: 'unsettle' } });
  k.post('void', reverseLines(s.journal), { ref: s.id, note: 'Paket' });
  s.voided = true;
  const c = k.sell('cash');
  k.post('void', reverseLines(c.journal), { ref: c.id, note: 'Paket' });
  k.post('unvoid', c.journal, { ref: c.id, note: 'Paket' });
  const e = k.post('expense', expenseLines('listrik', 'bsi', 9_000), { meta: { cat: 'Listrik' } });
  k.post('unexpense', unexpenseLines(e), { ref: e.id, note: 'Salah catat', meta: { cat: 'Listrik' } });
  assert.deepEqual(k.view().map((x) => [x.title, x.sub, x.amount, x.tone]).reverse(), [
    ['Paket', 'bon Budi · sudah dibatalkan', 28_000, 'debt'],
    ['Pelunasan Budi', 'lunas · masuk Kas Tunai', 28_000, 'in'],
    ['Batal: Pelunasan Budi', 'sisa 28.000 · keluar dari Kas Tunai', -28_000, 'out'],
    ['Batal: Paket', 'bon Budi', -28_000, 'debt'],
    ['Paket', 'masuk Kas Tunai', 28_000, 'in'],
    ['Batal: Paket', 'keluar dari Kas Tunai', -28_000, 'out'],
    ['Dipulihkan: Paket', 'masuk Kas Tunai', 28_000, 'in'],
    ['Listrik', 'dari BSI', -9_000, 'out'],
    ['Batal: Listrik', 'kembali ke BSI · Salah catat', 9_000, 'in'],
  ]);
});

test('pill Piutang: bon baru dan pelunasan; bon tetap ada di Penjualan', () => {
  const k = shop();
  const s = k.sell('debt', { debtor: 'Budi' });
  k.sell('cash');
  k.post('move', settleLines('cash', 5_000), { ref: s.id, note: 'Budi · Paket', meta: { act: 'settle' } });
  const pick = (g) => k.view().filter((e) => e.groups.includes(g)).map((e) => e.title);
  assert.deepEqual(pick('Piutang'), ['Pelunasan Budi', 'Paket']);
  assert.equal(k.view().find((e) => e.icon === 'settle').sub, 'sisa 23.000 · masuk Kas Tunai');
  // Data bon gagal dimuat: tetap tampil, hanya tanpa sisa.
  assert.equal(k.view({ bons: null }).find((e) => e.icon === 'settle').sub, 'Budi · Paket · masuk Kas Tunai');
  assert.equal(pick('Penjualan').length, 2);
});

test('penjualan tanpa jurnal tetap tampil; hari lain tidak ikut; pembatalan transaksi hari lain tetap bisa dibuka', () => {
  const k = shop();
  const lost = { ...k.sell('cash'), id: 'lama', journal: undefined };
  k.sales.push(lost);
  k.post('void', [{ acc: 'w:cash', amt: -5 }, { acc: 'revenue', amt: 5 }], { ref: 'kemarin', note: 'Casing' });
  k.post('expense', expenseLines('listrik', 'cash', 1), { day: '2026-12-22' });
  const list = k.view();
  assert.equal(list.length, 3);
  const x = list.find((e) => e.id === 'sale:lama');
  assert.match(x.sub, /tanpa jurnal/);
  assert.ok(x.empty && !x.lines.length);
  assert.equal(list.find((e) => e.title === 'Batal: Casing').saleId, 'kemarin');
});
