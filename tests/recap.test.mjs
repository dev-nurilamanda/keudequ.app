import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openBons, settledFor, unsettleLines, validateSettle } from '../src/lib/bon.ts';
import { balancesAt, buildRecap, expenseOn, orderWallets, recapHeader, recapTsv } from '../src/lib/recap.ts';
import { trxLines, trxMoney } from '../src/lib/transfer.ts';
import { expenseLines, validateExpense } from '../src/lib/expenses.ts';
import { countLines, isBalanced, moveLines, saleLines, settleLines, uncutSources, walletDeltas } from '../src/lib/wallets.ts';

const DAY = '2026-12-21';
const end = new Date(2026, 11, 22, 4).getTime(); // akhir hari usaha 21 Des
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
  const wallets = start();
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
    sell(price, cost, source, paymentMethod, accountId) {
      const s = { id: `s${sales.length}`, items: [{ productId: 'p', name: 'Pulsa', type: 'digital', price, cost, qty: 1, source }], total: price, profit: price - cost, paymentMethod, accountId, voided: false, clientCreatedAt: n };
      sales.push(s);
      post('sale', saleLines(s, wallets), { ref: s.id });
      return s;
    },
    trx(kind, nominal, admin, fee = 0) {
      const t = { kind, nominal, admin, cut: false, fee, walletId: 'bsi' };
      const m = trxMoney(t);
      sales.push({ id: `s${sales.length}`, items: [{ productId: 'x', name: kind, type: 'service', price: admin, cost: fee, qty: 1 }], total: m.charged, profit: m.profit, paymentMethod: kind === 'transfer' ? 'cash' : 'account', voided: false, trx: t });
      post('sale', trxLines(t));
    },
    count(fisik) {
      post('move', countLines(fisik - wallets[0].balance), { meta: { act: 'count', counted: fisik } });
    },
    recap: () => buildRecap(DAY, sales, journals, balancesAt(wallets, journals, end)),
  };
}
const sal = (r, id) => r.wallets.find((w) => w.id === id).balance;
const show = (name, r) => {
  if (process.env.SHOW) console.log(`\n## ${name}\n${recapTsv(r)}\n${r.productRevenue} + ${r.serviceRevenue} - ${r.cost} - ${r.expense} + (${r.drawerDiff}) = ${r.netProfit}`);
};
const row = (r) => Object.fromEntries(recapTsv(r).split('\n')[1].split('\t').map((v, i) => [recapHeader(r)[i], v]));

test('rekap: urutan kolom Sheet Nuril, 2 baris, angka polos, 0 tidak kosong', () => {
  assert.deepEqual(recapHeader(shop().recap()), ['Tanggal', 'Penjualan_Tunai', 'Penjualan_Bank', 'Penjualan_Bon', 'Pelunasan_Bon', 'HPP_WeKios', 'HPP_Digipos', 'HPP_Lainnya', 'Admin_Jasa', 'Nominal_Transfer', 'Nominal_TarikTunai', 'Pengeluaran', 'Laci_Catatan', 'Laci_Fisik', 'Selisih', 'Saldo_BSI', 'Saldo_WeKios', 'Saldo_Digipos', 'Saldo_DANA', 'Untung_Bersih']);
  const lines = recapTsv(shop().recap()).split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1], '21/12/2026\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t1000000\t1000000\t0\t2000000\t500000\t400000\t265000\t0');
});

test('kasus 1: jual pulsa tunai + jual pulsa bon', () => {
  const k = shop();
  k.sell(12_000, 10_500, 'WeKios', 'cash');
  k.sell(12_000, 10_300, 'Digipos', 'debt');
  k.count(1_012_000);
  const r = k.recap();
  show('Kasus 1', r);
  const c = row(r);
  assert.deepEqual([c.Penjualan_Tunai, c.Penjualan_Bon, c.HPP_WeKios, c.HPP_Digipos, c.Laci_Fisik, c.Untung_Bersih], ['12000', '12000', '10500', '10300', '1012000', '3200']);
});

test('kasus 2: transfer 500.000 admin 5.000 tunai; biaya bank sesuai yang dicatat, bukan tetap', () => {
  for (const [fee, net] of [[0, 5_000], [2_500, 2_500], [6_500, -1_500]]) {
    const k = shop();
    k.trx('transfer', 500_000, 5_000, fee);
    k.count(1_505_000);
    const r = k.recap();
    show(`Kasus 2, biaya bank ${fee}`, r);
    assert.equal(r.revenue, 5_000, 'nominal bukan pendapatan');
    assert.equal(r.nominalTransfer, 500_000);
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
  show('Kasus 3', r);
  assert.deepEqual([r.revenue, r.nominalWithdraw, r.nominalTransfer, r.drawerCount, sal(r, 'bsi'), r.netProfit], [5_000, 300_000, 0, 700_000, 2_305_000, 5_000]);
});

test('kasus 4: laci kurang 5.000 mengurangi untung, dan tidak terpotong lagi besok', () => {
  const k = shop();
  k.sell(12_000, 10_500, 'WeKios', 'cash');
  k.count(1_007_000);
  const r = k.recap();
  show('Kasus 4', r);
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

test('jual ke bank/e-wallet masuk Penjualan_Bank; sumber lain & kosong masuk HPP_Lainnya', () => {
  const k = shop();
  k.sell(28_000, 24_320, 'Digipos', 'account', 'bsi');
  k.sell(20_000, 8_000, 'Grosir', 'account', 'dana');
  k.sell(5_000, 2_000, undefined, 'cash');
  const r = k.recap();
  assert.deepEqual([r.saleCash, r.saleBank, r.saleDebt, r.cogsOther, r.cogsBy.dg], [5_000, 48_000, 0, 10_000, 24_320]);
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
  assert.deepEqual([r.settled, r.netProfit, r.drawerCount, sal(r, 'dana')], [12_000, 1_500, 1_005_000, 272_000]);
  k.post('move', unsettleLines(k.journals, s.id), { ref: s.id, meta: { act: 'unsettle' } });
  assert.equal(settledFor(k.journals, s.id), 0);
  assert.deepEqual([k.recap().settled, k.recap().drawerCount], [0, 1_000_000]);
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

test('saldo dihitung sampai akhir hari usaha; urutan dompet; tiap dompet aktif punya kolom', () => {
  const k = shop();
  const later = { id: 'z', day: '2026-12-22', at: end + 1, kind: 'move', note: '', wallets: [], lines: moveLines('cash', 'dg', 100_000) };
  const ws = [...start(), W('bri', 'Bank Rakyat Indonesia (BRI)', 'bank', 7_000, 5), W('old', 'Lama', 'ewallet', 9, 6, false)];
  assert.deepEqual(orderWallets(ws).map((w) => w.id), ['cash', 'wk', 'dg', 'dana', 'bsi', 'bri']);
  const r = buildRecap(DAY, [], [later], balancesAt(ws, [later], end));
  assert.deepEqual([r.drawerCount, sal(r, 'dg'), row(r).Saldo_BRI, row(r).Saldo_Lama], [1_100_000, 300_000, '7000', undefined]);
});

test('uji Nuril: laci 100.000, pengeluaran 5.000 dari laci, fisik 95.000 → untung hanya turun 5.000', () => {
  const k = shop();
  k.wallets[0].balance = 100_000;
  assert.match(validateExpense('listrik', undefined, 5_000), /dompet/);
  k.post('expense', expenseLines('listrik', 'cash', 5_000));
  assert.equal(k.recap().drawerBook, 95_000);
  k.count(95_000);
  const r = k.recap();
  show('Uji pengeluaran laci', r);
  assert.deepEqual([r.drawerBook, r.drawerCount, r.drawerDiff, r.expense, r.netProfit], [95_000, 95_000, 0, 5_000, -5_000]);
});

test('hanya dompet yang dibuat pemilik yang muncul; nama aplikasi server bebas', () => {
  const cols = (ws) => recapHeader(buildRecap(DAY, [], [], balancesAt(ws, [], end))).filter((c) => /^(HPP|Saldo)_/.test(c));
  assert.deepEqual(cols([W('cash', 'Laci tunai', 'cash', 1_528_000)]), ['HPP_Lainnya']);
  const other = [W('cash', 'Laci tunai', 'cash', 0), W('x', 'Agen Pulsa', 'server', 90_000, 1), W('g', 'GoPay', 'ewallet', 0, 2)];
  assert.deepEqual(cols(other), ['HPP_Agen_Pulsa', 'HPP_Lainnya', 'Saldo_Agen_Pulsa', 'Saldo_GoPay']);
  const sale = { items: [{ price: 12_000, cost: 10_500, qty: 1, source: 'agen pulsa' }], total: 12_000, paymentMethod: 'cash', voided: false };
  assert.equal(row(buildRecap(DAY, [sale], [], balancesAt(other, [], end))).HPP_Agen_Pulsa, '10500');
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
