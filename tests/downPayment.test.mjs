import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bonTrail, downError, openBons, receivableAt } from '../src/lib/bon.ts';
import { owedOf } from '../src/lib/ledger.ts';
import { trxLines, trxMoney } from '../src/lib/transfer.ts';
import { isBalanced, saleLines, settleLines, walletDeltas } from '../src/lib/wallets.ts';

const wallets = [{ id: 'cash', name: 'Laci tunai', kind: 'cash' }, { id: 'dana', name: 'DANA', kind: 'ewallet' }];
const settle = (saleId, at, wallet, amount) => ({ id: `j${at}`, day: 'x', at, kind: 'move', note: '', lines: settleLines(wallet, amount), wallets: [wallet], ref: saleId, meta: { act: 'settle' } });

test('dibayar sekarang: kosong boleh, penuh atau lebih ditolak, dompet wajib ada', () => {
  assert.equal(downError(20_000, 0, undefined), null);
  assert.equal(downError(20_000, 12_000, 'cash'), null);
  assert.equal(downError(20_000, 19_999, 'cash'), null);
  assert.match(downError(20_000, 20_000, 'cash'), /kurang dari 20\.000/);
  assert.match(downError(20_000, 25_000, 'cash'), /jangan pilih Utang/);
  assert.match(downError(20_000, 12_000, undefined), /Pilih uangnya/);
});

test('barang 20.000 dibayar 12.000: laci +12.000, bon sisa 8.000, untung tetap dari penjualan', () => {
  const sale = { id: 's', total: 20_000, profit: 2_200, paymentMethod: 'debt', debtor: 'Budi', voided: false, clientCreatedAt: 10, items: [{ name: 'Voucher', type: 'goods', price: 20_000, cost: 17_800, qty: 1 }] };
  sale.journal = saleLines(sale, wallets);
  const j = settle('s', 11, 'cash', 12_000);
  const journals = [{ id: 'a', day: 'x', at: 10, kind: 'sale', note: '', lines: sale.journal, wallets: [], ref: 's' }, j];
  assert.deepEqual(walletDeltas(j.lines), { cash: 12_000 });
  assert.deepEqual(openBons([sale], journals).map((b) => [b.settled, b.remaining]), [[12_000, 8_000]]);
  assert.equal(receivableAt(openBons([sale], journals), journals, 1_000), 8_000);
  assert.deepEqual(bonTrail(sale, journals).map((s) => [s.label, s.left]), [['Bon dibuat', 20_000], ['Dibayar', 8_000]]);
  assert.equal(j.lines.some((l) => l.acc === 'revenue'), false);
});

test('transfer utang: batas bayar sebagian = nilai bon, ditambah maupun dipotong; dompet yang sama tetap benar', () => {
  for (const cut of [false, true]) {
    const t = { kind: 'transfer', nominal: 20_000, admin: 3_000, cut, fee: 0, walletId: 'dana', discount: 0, debtor: 'Budi' };
    const m = trxMoney(t);
    const lines = trxLines(t);
    const sale = { id: 't', total: m.charged, profit: m.profit, paymentMethod: 'debt', debtor: 'Budi', voided: false, clientCreatedAt: 10, items: [], journal: lines, trx: t };
    assert.equal(m.customerPays, owedOf(sale));
    const j = settle('t', 11, 'dana', 5_000);
    assert.ok(isBalanced(j.lines));
    assert.equal(openBons([sale], [j])[0].remaining, m.customerPays - 5_000);
    assert.equal(walletDeltas([...lines, ...j.lines]).dana, 5_000 - m.customerGets);
  }
});
