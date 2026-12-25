import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bonTrail, openBons, receivableAt, settlementsOn, unsettleLines } from '../src/lib/bon.ts';
import { historyEvents } from '../src/lib/history.ts';
import { journalRows } from '../src/lib/journalSheet.ts';
import { owedOf, summarize } from '../src/lib/ledger.ts';
import { buildRecap, totalAssets } from '../src/lib/recap.ts';
import { trxLines, trxMoney, validateTrx } from '../src/lib/transfer.ts';
import { reverseLines, settleLines, walletDeltas } from '../src/lib/wallets.ts';

const DAY = '2026-12-21';
const END = new Date(2026, 11, 22, 4).getTime();
const W = (id, name, kind, balance, code) => ({ id, name, kind, balance, code, order: code, active: true, payable: true, opened: true });
const OVO = { name: 'OVO', short: 'OVO', kind: 'ewallet' };

/** Satu transfer yang dibayar nanti, memakai penyusun jurnal asli. */
function shop(over = {}) {
  const wallets = [W('cash', 'Laci tunai', 'cash', 100_000, 1101), W('sp', 'ShopeePay', 'ewallet', 500_000, 1301)];
  const journals = [];
  const t = { kind: 'transfer', nominal: 20_000, admin: 3_000, cut: false, fee: 0, walletId: 'sp', debtor: 'Budi', ...over };
  const m = trxMoney(t);
  const post = (kind, lines, extra) => {
    assert.equal(lines.reduce((a, l) => a + l.amt, 0), 0, 'jurnal seimbang');
    journals.push({ id: `j${journals.length}`, day: DAY, at: END - 9e6 + journals.length, kind, note: '', lines, wallets: [], ref: 's1', ...extra });
    for (const [id, amt] of Object.entries(walletDeltas(lines))) wallets.find((w) => w.id === id).balance += amt;
  };
  const sale = { id: 's1', items: [{ productId: 'trx_transfer', name: 'Transfer 20.000 ke OVO', type: 'service', price: t.admin, cost: t.fee, qty: 1 }], total: m.charged, profit: m.profit, paymentMethod: 'debt', debtor: 'Budi', voided: false, day: DAY, clientCreatedAt: END - 9e6, journal: trxLines(t), trx: t };
  post('sale', sale.journal, { meta: { trx: 'transfer' } });
  const bal = (id) => wallets.find((w) => w.id === id).balance;
  const owed = () => receivableAt(openBons([sale], journals), journals, END);
  return { wallets, journals, sale, m, post, bal, owed };
}

test('transfer utang: laci tidak bertambah, dompet berkurang, bon = talangan + admin, pendapatan hanya admin', () => {
  const k = shop();
  assert.deepEqual([k.bal('cash'), k.bal('sp'), k.owed()], [100_000, 480_000, 23_000]);
  const s = summarize([k.sale]);
  assert.deepEqual([s.revenue, s.profit, s.debt], [3_000, 3_000, 23_000]);
  const r = buildRecap(DAY, [k.sale], k.journals, k.wallets);
  assert.deepEqual([r.saleDebt, r.serviceRevenue, r.netProfit], [23_000, 3_000, 3_000]);
  assert.equal(totalAssets(k.wallets, k.owed()), 600_000 + 3_000, 'harta naik sebesar untungnya');
  const rows = journalRows(DAY, k.journals, k.wallets, [k.sale]).map((x) => [x.code, x.debit, x.credit]);
  assert.deepEqual(rows, [[1301, 0, 20_000], [1501, 23_000, 0], [4102, 0, 3_000]]);
});

test('dibayar: mencicil lalu lunas, laci bertambah persis tagihannya, pendapatan tidak dihitung dua kali', () => {
  const k = shop();
  k.post('move', settleLines('cash', 10_000), { meta: { act: 'settle' } });
  assert.equal(k.owed(), 13_000);
  assert.equal(settlementsOn(DAY, [k.sale], k.journals)[0].left, 13_000);
  k.post('move', settleLines('cash', 13_000), { meta: { act: 'settle' } });
  assert.deepEqual([k.owed(), k.bal('cash'), openBons([k.sale], k.journals).length], [0, 123_000, 0]);
  assert.deepEqual(bonTrail(k.sale, k.journals).map((x) => x.left), [23_000, 13_000, 0]);
  assert.equal(buildRecap(DAY, [k.sale], k.journals, k.wallets).revenue, 3_000);
  k.post('move', unsettleLines(k.journals, 's1'), { meta: { act: 'unsettle' } });
  assert.deepEqual([k.owed(), k.bal('cash')], [23_000, 100_000]);
});

test('dibatalkan: semua saldo dan piutang kembali', () => {
  const k = shop({ fee: 1_000 });
  k.sale.voided = true;
  k.post('void', reverseLines(k.sale.journal), { meta: { trx: 'transfer' } });
  assert.deepEqual([k.bal('cash'), k.bal('sp'), k.owed()], [100_000, 500_000, 0]);
  assert.deepEqual(journalRows(DAY, k.journals, k.wallets, [k.sale]), []);
});

test('nilai bon selalu sama dengan piutang di jurnal: ditambah, dipotong, diskon, biaya bank', () => {
  for (const cut of [false, true])
    for (const discount of [0, 1_000, 3_000])
      for (const fee of [0, 2_500]) {
        const k = shop({ cut, discount, fee });
        const piutang = k.sale.journal.find((l) => l.acc === 'receivable').amt;
        assert.equal(owedOf(k.sale), piutang, JSON.stringify({ cut, discount, fee }));
        assert.equal(k.owed(), piutang);
      }
});

test('utang + admin terpisah: bon hanya nominalnya, admin sudah diterima; dibatalkan kembali semua', () => {
  for (const adminTo of ['cash', 'sp']) {
    const k = shop({ adminTo, fee: 1_000 });
    assert.equal(k.owed(), 20_000);
    assert.equal(owedOf(k.sale), 20_000);
    assert.equal(k.bal(adminTo) - (adminTo === 'cash' ? 100_000 : 479_000), 3_000);
    assert.equal(totalAssets(k.wallets, k.owed()), 600_000 + 2_000, 'harta naik sebesar untungnya');
    k.sale.voided = true;
    k.post('void', reverseLines(k.sale.journal), { meta: { trx: 'transfer' } });
    assert.deepEqual([k.bal('cash'), k.bal('sp'), k.owed()], [100_000, 500_000, 0]);
  }
});

test('nama wajib untuk utang; tunai dan tarik tunai tidak berubah', () => {
  const t = { kind: 'transfer', nominal: 20_000, admin: 3_000, cut: false, fee: 0, walletId: 'sp' };
  assert.equal(validateTrx({ ...t, debtor: '  ' }, OVO), 'Tulis nama yang berutang.');
  assert.equal(validateTrx({ ...t, debtor: 'Budi' }, OVO), null);
  assert.equal(validateTrx(t, OVO), null);
  assert.ok(trxLines(t).some((l) => l.acc === 'w:cash' && l.amt === 23_000));
  assert.deepEqual(trxLines({ ...t, kind: 'withdraw', debtor: 'Budi' }), trxLines({ ...t, kind: 'withdraw' }));
});

test('Riwayat: masuk pill Penjualan dan Piutang, keterangannya menyebut nama dan nilai bon', () => {
  const k = shop();
  const [e] = historyEvents({ day: DAY, journals: k.journals, sales: [k.sale], bons: { sales: [k.sale], journals: k.journals }, wallets: k.wallets, isOwner: true, ownerUid: 'own' });
  assert.deepEqual([e.groups, e.icon, e.amount, e.sub], [['Penjualan', 'Piutang'], 'transfer', 3_000, 'pendapatan admin · bon Budi 23.000']);
});
