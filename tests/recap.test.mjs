import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openBons, settledFor, unsettleLines, validateSettle } from '../src/lib/bon.ts';
import { journalRows, journalTsv, withoutJournal } from '../src/lib/journalSheet.ts';
import { totalAssets, balancesAt, buildRecap, drawerFlow, expenseOn, orderWallets } from '../src/lib/recap.ts';
import { trxLines, trxMoney } from '../src/lib/transfer.ts';
import { expenseLines, validateExpense } from '../src/lib/expenses.ts';
import { withCodes } from '../src/lib/accountCodes.ts';
import { countLines, isBalanced, moveLines, ownerLines, reverseLines, saleLines, settleLines, uncutSources, walletDeltas } from '../src/lib/wallets.ts';

const DAY = '2026-12-21';
const end = new Date(2026, 11, 22, 4).getTime(); // akhir hari 21 Des (hari lama, 04.00)
const W = (id, name, kind, balance, order = 0, active = true) => ({ id, name, kind, balance, order, active, payable: true, source: kind === 'server', opened: true });
const start = () => [
  W('cash', 'Laci tunai', 'cash', 1_000_000, 0),
  W('bsi', 'Bank Syariah Indonesia (BSI)', 'bank', 2_000_000, 1),
  W('wk', 'WeKios', 'server', 500_000, 2),
  W('dg', 'Digipos', 'server', 400_000, 3),
  W('dana', 'DANA', 'ewallet', 265_000, 4),
];

/** Kios mini: memakai penyusun jurnal ASLI aplikasi, saldo dompet mengikuti jurnal. */
function shop() {
  const wallets = withCodes(start());
  const sales = [];
  const journals = [];
  let n = 0;
  const post = (kind, lines, extra = {}) => {
    assert.ok(isBalanced(lines), 'jurnal seimbang');
    n += 1;
    journals.push({ id: `j${n}`, day: DAY, at: end - 3_600_000 + n, kind, note: '', lines, wallets: [], ...extra });
    for (const [id, amt] of Object.entries(walletDeltas(lines))) wallets.find((w) => w.id === id).balance += amt;
  };
  return {
    wallets, sales, journals, post,
    sell(price, cost, source, paymentMethod, accountId, debtor) {
      const s = { id: `s${sales.length}`, items: [{ productId: 'p', name: 'Pulsa', type: 'digital', price, cost, qty: 1, source }], total: price, profit: price - cost, paymentMethod, accountId, debtor, voided: false, clientCreatedAt: n };
      sales.push(s);
      post('sale', saleLines(s, wallets), { ref: s.id });
      return s;
    },
    trx(kind, nominal, admin, fee = 0) {
      const t = { kind, nominal, admin, cut: false, fee, walletId: 'bsi' };
      const m = trxMoney(t);
      sales.push({ id: `s${sales.length}`, items: [{ productId: 'x', name: kind, type: 'service', price: admin, cost: fee, qty: 1 }], total: m.charged, profit: m.profit, paymentMethod: kind === 'transfer' ? 'cash' : 'account', voided: false, trx: t });
      post('sale', trxLines(t), { meta: { trx: kind } });
    },
    count(fisik) {
      post('move', countLines(fisik - wallets[0].balance), { meta: { act: 'count', counted: fisik } });
    },
    /** { 'Kas Tunai': 12000, Penjualan: -12000 }: debit +, kredit −. Sekaligus memastikan seimbang. */
    sheet() {
      const rows = journalRows(DAY, journals, wallets, sales);
      const t = (k) => rows.reduce((a, r) => a + r[k], 0);
      assert.equal(t('debit'), t('credit'), 'debit = kredit');
      const out = {};
      for (const r of rows) out[r.account] = (out[r.account] ?? 0) + r.debit - r.credit;
      return out;
    },
    recap: () => buildRecap(DAY, sales, journals, balancesAt(wallets, journals, end)),
  };
}
const sal = (r, id) => r.wallets.find((w) => w.id === id).balance;

test('salin jurnal: bentuk tabel Nuril dengan nomor akun, tanpa judul, angka polos, 0 tidak kosong', () => {
  const k = shop();
  assert.equal(journalTsv(DAY, journalRows(DAY, k.journals, k.wallets, k.sales)), '', 'hari kosong');
  k.sell(100_000, 80_000, 'WeKios', 'cash');
  k.sell(35_000, 20_000, 'Grosir', 'debt', undefined, 'Budi');
  k.trx('transfer', 500_000, 5_000);
  k.trx('withdraw', 300_000, 5_000);
  assert.deepEqual(journalTsv(DAY, journalRows(DAY, k.journals, k.wallets, k.sales)).split('\n'), [
    '21/12/2026\t1101\tKas Tunai\tKas Tunai bertambah per Tanggal 21/12/2026\t305000\t0',
    '21/12/2026\t1201\tBank Syariah Indonesia (BSI)\tSaldo Bank Syariah Indonesia (BSI) berkurang per Tanggal 21/12/2026\t0\t195000',
    '21/12/2026\t1501\tPiutang\tBon Budi per Tanggal 21/12/2026\t35000\t0',
    '21/12/2026\t4101\tPenjualan\tPenjualan per Tanggal 21/12/2026\t0\t135000',
    '21/12/2026\t4102\tPendapatan Transfer\tPendapatan Transfer per Tanggal 21/12/2026\t0\t5000',
    '21/12/2026\t4103\tPendapatan Tarik Tunai\tPendapatan Tarik Tunai per Tanggal 21/12/2026\t0\t5000',
    '21/12/2026\t5101\tHPP\tModal Penjualan per Tanggal 21/12/2026\t100000\t0',
    '21/12/2026\t1401\tWeKios\tSaldo WeKios berkurang per Tanggal 21/12/2026\t0\t80000',
    '21/12/2026\t1600\tPersediaan\tModal barang terjual per Tanggal 21/12/2026\t0\t20000',
  ]);
});

test('salin jurnal: semua jenis mutasi; untungnya sama dengan Laporan, kas sama dengan perubahan dompet', () => {
  const k = shop();
  const before = Object.fromEntries(k.wallets.map((w) => [w.id, w.balance]));
  const s = k.sell(28_000, 24_320, 'Digipos', 'debt');
  k.trx('transfer', 500_000, 5_000, 2_500);
  k.post('capital', ownerLines('capital', 'cash', 200_000));
  k.post('drawing', ownerLines('drawing', 'cash', 50_000));
  k.post('move', moveLines('cash', 'wk', 100_000, 1_500));
  k.post('expense', expenseLines('listrik', 'bsi', 20_000), { meta: { cat: 'Listrik' } });
  k.post('move', settleLines('dana', 10_000), { ref: s.id, meta: { act: 'settle' } });
  k.count(k.wallets[0].balance - 3_000);
  const x = k.sheet();
  assert.deepEqual([x.Piutang, x['Modal Pemilik'], x.Prive, x['Selisih Kas'], x.Pengeluaran], [18_000, -200_000, 50_000, 3_000, 24_000]);
  assert.equal(-(x.Penjualan + x['Pendapatan Transfer'] + x.HPP + x.Pengeluaran + x['Selisih Kas']), k.recap().netProfit);
  const moved = (id) => k.wallets.find((w) => w.id === id).balance - before[id];
  assert.deepEqual([x['Kas Tunai'], x['Bank Syariah Indonesia (BSI)'], x.WeKios, x.Digipos, x.DANA], ['cash', 'bsi', 'wk', 'dg', 'dana'].map(moved));
  const notes = journalRows(DAY, k.journals, k.wallets, k.sales).map((r) => r.note).join('|');
  assert.match(notes, /Listrik per.*Biaya admin per.*Laci kurang per/);
});

test('salin jurnal: batal di hari yang sama hilang; hari lain tidak ikut; dompet terhapus tetap seimbang', () => {
  const k = shop();
  const s = k.sell(12_000, 10_500, 'WeKios', 'cash');
  s.voided = true;
  k.post('void', reverseLines(k.journals[0].lines), { ref: s.id });
  k.journals.push({ ...k.journals[0], id: 'besok', day: '2026-12-22' });
  assert.deepEqual(k.sheet(), {});
  const rows = journalRows('2026-12-22', k.journals, k.wallets.slice(0, 1), []);
  assert.equal(rows.reduce((a, r) => a + r.debit - r.credit, 0), 0);
  assert.ok(rows.some((r) => r.account === 'Dompet terhapus'));
  assert.equal(withoutJournal([{ voided: false }, { voided: true }, { voided: false, journal: [{ acc: 'w:cash', amt: 1 }] }]), 1);
});

test('kasus 1: jual pulsa tunai + jual pulsa bon', () => {
  const k = shop();
  k.sell(12_000, 10_500, 'WeKios', 'cash');
  k.sell(12_000, 10_300, 'Digipos', 'debt');
  k.count(1_012_000);
  const r = k.recap();
  assert.deepEqual([r.productRevenue, r.saleDebt, r.cost, r.drawerCount, r.netProfit], [24_000, 12_000, 20_800, 1_012_000, 3_200]);
  assert.deepEqual(k.sheet(), { 'Kas Tunai': 12_000, Piutang: 12_000, Penjualan: -24_000, HPP: 20_800, WeKios: -10_500, Digipos: -10_300 });
});

test('kasus 2: transfer 500.000 admin 5.000 tunai; biaya bank sesuai yang dicatat, bukan tetap', () => {
  for (const [fee, net] of [[0, 5_000], [2_500, 2_500], [6_500, -1_500]]) {
    const k = shop();
    k.trx('transfer', 500_000, 5_000, fee);
    k.count(1_505_000);
    const r = k.recap();
    assert.equal(r.revenue, 5_000, 'nominal bukan pendapatan');
    assert.equal(k.sheet()['Kas Tunai'], 505_000);
    assert.equal(r.expense, fee);
    assert.equal(sal(r, 'bsi'), 1_500_000 - fee);
    assert.equal(r.netProfit, net);
  }
});

test('kasus 3: tarik tunai 300.000 admin 5.000', () => {
  const k = shop();
  k.trx('withdraw', 300_000, 5_000);
  k.count(700_000);
  const r = k.recap();
  assert.deepEqual([r.revenue, r.drawerCount, sal(r, 'bsi'), r.netProfit], [5_000, 700_000, 2_305_000, 5_000]);
});

test('kasus 4: laci kurang 5.000 mengurangi untung, dan tidak terpotong lagi besok', () => {
  const k = shop();
  k.sell(12_000, 10_500, 'WeKios', 'cash');
  k.count(1_007_000);
  const r = k.recap();
  assert.deepEqual([r.drawerBook, r.drawerCount, r.drawerDiff, r.netProfit], [1_012_000, 1_007_000, -5_000, -3_500]);
  const besok = buildRecap('2026-12-22', [], k.journals, balancesAt(k.wallets, k.journals, end + 86_400_000));
  assert.deepEqual([besok.drawerBook, besok.drawerDiff, besok.netProfit, besok.counted], [1_007_000, 0, 0, false]);
});

test('hitung laci: hitung ulang dijumlah; selisih 0 tetap dianggap sudah dihitung', () => {
  const k = shop();
  assert.equal(k.recap().counted, false);
  k.count(995_000);
  k.count(1_000_000);
  const r = k.recap();
  assert.deepEqual([r.counted, r.drawerBook, r.drawerCount, r.drawerDiff], [true, 1_000_000, 1_000_000, 0]);
  const z = shop();
  z.count(1_000_000);
  assert.equal(z.recap().counted, true);
});

test('jual ke bank/e-wallet; modal dari sumber lain & kosong masuk Persediaan', () => {
  const k = shop();
  k.sell(28_000, 24_320, 'Digipos', 'account', 'bsi');
  k.sell(20_000, 8_000, 'Grosir', 'account', 'dana');
  k.sell(5_000, 2_000, undefined, 'cash');
  const r = k.recap();
  assert.deepEqual(k.sheet(), { 'Kas Tunai': 5_000, 'Bank Syariah Indonesia (BSI)': 28_000, DANA: 20_000, Penjualan: -53_000, HPP: 34_320, Digipos: -24_320, Persediaan: -10_000 });
  assert.equal(r.totalMoney, r.drawerCount + sal(r, 'bsi') + sal(r, 'dana'));
});

test('penjualan batal tidak dihitung', () => {
  const k = shop();
  k.sell(12_000, 10_500, 'WeKios', 'cash').voided = true;
  const r = k.recap();
  assert.deepEqual([r.revenue, r.cost, r.count], [0, 0, 0]);
});

test('bon: dilunasi sebagian lalu lunas; uang bertambah, untung tidak; bisa dibatalkan', () => {
  const k = shop();
  const s = k.sell(12_000, 10_500, 'WeKios', 'debt');
  const pay = (w, n) => k.post('move', settleLines(w, n), { ref: s.id, meta: { act: 'settle' } });
  pay('cash', 5_000);
  assert.equal(openBons(k.sales, k.journals)[0].remaining, 7_000);
  pay('dana', 7_000);
  assert.equal(openBons(k.sales, k.journals).length, 0);
  const r = k.recap();
  assert.deepEqual([k.sheet().Piutang, r.netProfit, r.drawerCount, sal(r, 'dana')], [0, 1_500, 1_005_000, 272_000]);
  k.post('move', unsettleLines(k.journals, s.id), { ref: s.id, meta: { act: 'unsettle' } });
  assert.equal(settledFor(k.journals, s.id), 0);
  assert.deepEqual([k.sheet().Piutang, k.recap().drawerCount], [12_000, 1_000_000]);
  assert.match(validateSettle(7_000, 8_000, 'cash'), /lebih besar/);
  assert.equal(validateSettle(7_000, 7_000, 'cash'), null);
});

test('pengeluaran: beban + biaya admin Pindah saldo (jurnal asli), dikurangi pembatalan', () => {
  const k = shop();
  k.post('expense', [{ acc: 'expense:listrik', amt: 50_000 }, { acc: 'w:cash', amt: -50_000 }]);
  k.post('unexpense', [{ acc: 'expense:listrik', amt: -50_000 }, { acc: 'w:cash', amt: 50_000 }]);
  k.post('move', moveLines('cash', 'bsi', 100_000, 5_000));
  assert.equal(expenseOn(k.journals, DAY), 5_000);
  assert.equal(k.recap().netProfit, -5_000);
});

test('saldo dihitung sampai akhir hari usaha; urutan dompet', () => {
  const k = shop();
  const later = { id: 'z', day: '2026-12-22', at: end + 1, kind: 'move', note: '', wallets: [], lines: moveLines('cash', 'dg', 100_000) };
  const ws = [...start(), W('bri', 'Bank Rakyat Indonesia (BRI)', 'bank', 7_000, 5), W('old', 'Lama', 'ewallet', 9, 6, false)];
  assert.deepEqual(orderWallets(ws).map((w) => w.id), ['cash', 'wk', 'dg', 'dana', 'bsi', 'bri']);
  const r = buildRecap(DAY, [], [later], balancesAt(ws, [later], end));
  assert.deepEqual([r.drawerCount, sal(r, 'dg'), sal(r, 'bri')], [1_100_000, 300_000, 7_000]);
});

test('uji Nuril: laci 100.000, pengeluaran 5.000 dari laci, fisik 95.000 → untung hanya turun 5.000', () => {
  const k = shop();
  k.wallets[0].balance = 100_000;
  assert.match(validateExpense('listrik', undefined, 5_000), /dompet/);
  k.post('expense', expenseLines('listrik', 'cash', 5_000));
  assert.equal(k.recap().drawerBook, 95_000);
  k.count(95_000);
  const r = k.recap();
  assert.deepEqual([r.drawerBook, r.drawerCount, r.drawerDiff, r.expense, r.netProfit], [95_000, 95_000, 0, 5_000, -5_000]);
});

test('nama aplikasi server tidak pernah terkunci di kode', () => {
  const root = new URL('../src/', import.meta.url);
  const bad = readdirSync(root, { recursive: true })
    .filter((f) => /\.tsx?$/.test(f))
    .filter((f) => readFileSync(new URL(f, root), 'utf8').split('\n').some((l) => !/^\s*(\*|\/\/|\/\*)/.test(l) && /['"`](wekios|digipos)['"`]/i.test(l)));
  assert.deepEqual(bad, []);
});

test('penjualan digital: dompet server terpotong, atau diperingatkan bila tidak bisa', () => {
  const k = shop();
  k.sell(28_000, 24_320, 'Digipos', 'cash');
  assert.equal(k.wallets.find((w) => w.id === 'dg').balance, 375_680);
  const it = (source, type = 'digital', cost = 24_320) => ({ type, cost, qty: 1, source });
  assert.deepEqual(uncutSources([it('Digipos'), it('WeKios')], k.wallets), []);
  assert.deepEqual(uncutSources([it('Digipos'), it('Digipos')], k.wallets.slice(0, 2)), ['Digipos']);
  assert.deepEqual(uncutSources([it(undefined)], k.wallets), ['']);
  assert.deepEqual(uncutSources([it('Digipos')], [W('dg', 'Digipos', 'server', 0, 0, false)]), ['Digipos'], 'dompet nonaktif');
  assert.deepEqual(uncutSources([it('Grosir', 'goods'), it(undefined, 'digital', 0)], k.wallets), [], 'barang fisik & tanpa modal tidak diperingatkan');
});

test('laci dihitung lalu ada jualan: hasil hitungan tetap, perubahannya terpisah; hitung ulang tetap benar', () => {
  const k = shop();
  k.count(995_000);
  k.sell(20_000, 12_000, 'WeKios', 'cash');
  let r = k.recap();
  assert.deepEqual([r.drawerBook, r.drawerCount, r.drawerDiff, r.drawerAfter, r.drawerBalance], [1_000_000, 995_000, -5_000, 20_000, 1_015_000]);
  assert.equal(r.totalMoney, r.drawerBalance + sal(r, 'bsi') + sal(r, 'dana'));
  k.count(1_020_000);
  r = k.recap();
  assert.deepEqual([r.drawerBook, r.drawerCount, r.drawerDiff, r.drawerAfter], [1_020_000, 1_020_000, 0, 0]);
});

test('dompet yang dinonaktifkan kemudian tetap dihitung di total hari lama', () => {
  const ws = [W('cash', 'Laci tunai', 'cash', 800_000), W('dana', 'DANA', 'ewallet', 0, 1, false)];
  const move = { id: 'z', day: '2026-12-23', at: end + 1, kind: 'move', lines: moveLines('dana', 'cash', 300_000) };
  const r = buildRecap(DAY, [], [move], balancesAt(ws, [move], end));
  assert.deepEqual([r.totalMoney, sal(r, 'dana')], [800_000, 300_000]);
  assert.equal(balancesAt(ws, [move], end + 2).length, 1, 'sesudah kosong tidak tampil lagi');
});

test('laci: saldo awal + masuk − keluar + selisih = saldo akhir', () => {
  const k = shop();
  k.sell(84_000, 72_960, 'WeKios', 'cash');
  k.post('expense', expenseLines('listrik', 'cash', 5_000));
  k.count(k.wallets[0].balance - 2_000);
  k.sell(10_000, 8_000, 'WeKios', 'cash');
  const r = k.recap();
  assert.deepEqual(drawerFlow(k.journals, DAY, r.drawerBalance), { start: 1_000_000, in: 94_000, out: 5_000 });
  assert.equal(r.drawerBalance, 1_000_000 + 94_000 - 5_000 - 2_000);
});

test('hitung laci lewat tengah malam: selisih masuk tanggal dihitung, hari sebelumnya tidak berubah', () => {
  // Jual 26 Des 22.00, laci dihitung 27 Des 01.30 dan kurang 5.000.
  const mid = new Date(2026, 11, 27).getTime();
  const lines = [{ acc: 'w:cash', amt: 20_000 }, { acc: 'revenue', amt: -20_000 }];
  const js = [
    { id: 'a', day: '2026-12-26', at: mid - 7_200_000, kind: 'sale', lines },
    { id: 'b', day: '2026-12-27', at: mid + 5_400_000, kind: 'move', lines: countLines(-5_000), meta: { act: 'count', counted: 515_000 } },
  ];
  const ws = [W('cash', 'Laci tunai', 'cash', 515_000)];
  const r26 = buildRecap('2026-12-26', [], js, balancesAt(ws, js, mid));
  const r27 = buildRecap('2026-12-27', [], js, balancesAt(ws, js, mid + 86_400_000));
  assert.deepEqual([r26.drawerBalance, r26.counted, r26.drawerDiff, r26.netProfit], [520_000, false, 0, 0]);
  assert.deepEqual([r27.drawerCount, r27.countedAt, r27.drawerDiff, r27.netProfit], [515_000, mid + 5_400_000, -5_000, -5_000]);
  // Jurnal 26 Des bisa disalin tanpa hitung laci, tetap seimbang; selisihnya ada di jurnal 27 Des.
  const rows = journalRows('2026-12-26', js, withCodes(ws), []);
  assert.deepEqual(rows.map((x) => [x.account, x.debit, x.credit]), [['Kas Tunai', 20_000, 0], ['Penjualan', 0, 20_000]]);
  assert.deepEqual(journalRows('2026-12-27', js, withCodes(ws), []).map((x) => [x.account, x.debit, x.credit]), [['Kas Tunai', 0, 5_000], ['Selisih Kas', 5_000, 0]]);
});

test('kulakan ke dompet Barang: Total uang turun, untung tetap, jurnal salinan seimbang dengan akun Persediaan', () => {
  const at = end - 1000;
  const move = { id: 'k', day: DAY, at, kind: 'move', lines: moveLines('cash', 'rak', 600_000, 0) };
  const ws = [W('rak', 'Persediaan', 'goods', 600_000, 5), W('cash', 'Laci tunai', 'cash', 437_000), W('wk', 'WeKios', 'server', 500_000, 2)];
  const r = buildRecap(DAY, [], [move], balancesAt(ws, [move], end));
  assert.deepEqual([r.totalMoney, r.netProfit, r.expense], [437_000, 0, 0]);
  assert.deepEqual(r.wallets.map((w) => w.id), ['cash', 'wk', 'rak'], 'Barang paling bawah');
  assert.deepEqual(journalRows(DAY, [move], ws, []).map((x) => [x.account, x.debit, x.credit]), [['Kas Tunai', 0, 600_000], ['Persediaan', 600_000, 0]]);
});

test('Total harta = modal + untung − ambil pribadi: tunai, bon, kulakan, admin, selisih laci', () => {
  const k = shop();
  const start = totalAssets(k.wallets, 0);
  k.wallets.push({ ...W('rak', 'Persediaan', 'goods', 0, 9), source: true });
  k.post('capital', ownerLines('capital', 'cash', 100_000));
  k.post('drawing', ownerLines('drawing', 'cash', 30_000));
  k.post('move', moveLines('cash', 'rak', 60_000, 0));
  k.post('move', moveLines('cash', 'bsi', 50_000, 2_500));
  k.sell(17_000, 14_500, 'Persediaan', 'cash');
  k.sell(20_000, 17_800, 'Persediaan', 'debt', undefined, 'Budi');
  k.count(k.wallets[0].balance - 1_000);
  const owed = k.journals.flatMap((j) => j.lines).reduce((s, l) => s + (l.acc === 'receivable' ? l.amt : 0), 0);
  const r = k.recap();
  assert.equal(owed, 20_000);
  assert.equal(r.netProfit, 2_500 + 2_200 - 2_500 - 1_000);
  assert.equal(totalAssets(r.wallets, owed), start + r.capital - r.drawn + r.netProfit);
});
