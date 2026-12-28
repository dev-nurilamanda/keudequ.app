import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bonTrail, groupDebtors, openBons, paidBonIds, receivableAt, settlementsOn, splitPayment, unsettleLines, validateSettle } from '../src/lib/bon.ts';
import { reverseLines, saleLines, settleLines } from '../src/lib/wallets.ts';

const wallets = [{ id: 'cash', name: 'Laci tunai', kind: 'cash' }];
const END = 1_000; // tutup buku hari pertama

function book() {
  const sales = [];
  const journals = [];
  const post = (at, kind, lines, extra = {}) => journals.push({ id: `j${journals.length}`, day: 'x', at, kind, note: '', lines, wallets: [], ...extra });
  const bon = (at, debtor, total) => {
    const s = { id: `s${sales.length}`, debtor, total, profit: 0, paymentMethod: 'debt', voided: false, clientCreatedAt: at, items: [{ name: 'Paket', price: total, cost: 0, qty: 1 }] };
    s.journal = saleLines(s, wallets);
    sales.push(s);
    post(at, 'sale', s.journal, { ref: s.id });
    return s;
  };
  const people = () => groupDebtors(openBons(sales, journals));
  /** Bayar seperti di aplikasi: satu jurnal per bon yang kebagian. */
  const pay = (at, name, amount) => {
    const p = people().find((x) => x.name === name);
    assert.equal(validateSettle(p.total, amount, 'cash'), null);
    for (const x of splitPayment(p.bons, amount)) if (x.pay) post(at, 'move', settleLines('cash', x.pay), { ref: x.bon.sale.id, meta: { act: 'settle' } });
  };
  const total = (to) => receivableAt(openBons(sales, journals), journals, to);
  return { sales, journals, post, bon, people, pay, total };
}

test('satu orang satu baris, bon paling lama di atas; huruf besar dan spasi tidak membuat orang baru', () => {
  const k = book();
  k.bon(20, 'Siti', 30_000);
  k.bon(10, 'Budi', 28_000);
  k.bon(30, ' budi ', 15_000);
  k.bon(40, 'Bang  Budi', 1_000);
  assert.deepEqual(k.people().map((p) => [p.name, p.total, p.bons.length]), [['Budi', 43_000, 2], ['Siti', 30_000, 1], ['Bang  Budi', 1_000, 1]]);
});

test('cicilan: memotong bon paling lama dulu, sisanya benar tiap kali, hilang setelah lunas', () => {
  const k = book();
  k.bon(10, 'Budi', 28_000);
  k.bon(20, 'Budi', 15_000);
  assert.deepEqual(splitPayment(k.people()[0].bons, 30_000).map((x) => [x.pay, x.left]), [[28_000, 0], [2_000, 13_000]]);
  k.pay(30, 'Budi', 30_000);
  assert.deepEqual(k.people().map((p) => [p.total, p.bons.length, p.bons[0].settled]), [[13_000, 1, 2_000]]);
  k.pay(40, 'Budi', 5_000);
  assert.equal(k.people()[0].total, 8_000);
  assert.match(validateSettle(8_000, 8_001, 'cash'), /lebih besar/);
  assert.match(validateSettle(8_000, 0, 'cash'), /Isi jumlah/);
  k.pay(50, 'Budi', 8_000);
  assert.equal(k.people().length, 0);
  assert.equal(k.journals.filter((j) => j.lines.some((l) => l.acc === 'revenue')).length, 2, 'Penjualan hanya muncul saat bon dibuat');
});

test('piutang saat tutup tidak berubah oleh pelunasan, bon baru, atau pembatalan sesudahnya', () => {
  const k = book();
  k.bon(10, 'Budi', 28_000);
  const s = k.bon(20, 'Siti', 10_000);
  k.pay(500, 'Budi', 8_000);
  assert.equal(k.total(END), 30_000);
  k.pay(END, 'Budi', 20_000); // tepat 04.00 = hari berikutnya
  k.bon(END + 5, 'Agus', 7_000);
  k.post(END + 9, 'void', reverseLines(s.journal), { ref: s.id });
  s.voided = true;
  assert.equal(k.total(END), 30_000);
  assert.equal(k.total(END * 9), 7_000);
});

test('bon tanpa jurnal (dompet belum ada) dihitung hanya sejak dibuat', () => {
  const k = book();
  k.sales.push({ ...k.bon(10, 'Budi', 5_000), id: 'lama', clientCreatedAt: END + 1, journal: undefined, total: 9_000 });
  assert.deepEqual([k.total(END), k.total(END * 9)], [5_000, 14_000]);
});

test('perjalanan bon: sisa sesudah tiap kejadian, tidak berubah oleh cicilan berikutnya', () => {
  const k = book();
  const s = k.bon(10, 'Budi', 28_000);
  k.bon(11, 'Budi', 5_000);
  k.pay(20, 'Budi', 20_000);
  assert.deepEqual(settlementsOn('x', k.sales, k.journals).map((p) => [p.name, p.item, p.amount, p.left, p.walletIds]), [['Budi', 'Paket', 20_000, 8_000, ['cash']]]);
  k.pay(30, 'Budi', 13_000);
  k.post(40, 'move', unsettleLines(k.journals, s.id), { ref: s.id, meta: { act: 'unsettle' } });
  assert.deepEqual(bonTrail(s, k.journals).map((x) => [x.label, x.amount, x.left]), [
    ['Bon dibuat', 28_000, 28_000],
    ['Dibayar', 20_000, 8_000],
    ['Dibayar', 8_000, 0],
    ['Pelunasan dibatalkan', -28_000, 28_000],
  ]);
  assert.equal(settlementsOn('x', k.sales, k.journals)[0].left, 8_000);
  assert.equal(settlementsOn('besok', k.sales, k.journals).length, 0);
});

test('kartu bon: cicilan tetap kuning, lunas = paid, pelunasan dibatalkan = belum lagi, dibatalkan bukan lunas', () => {
  const k = book();
  const s = k.bon(10, 'Budi', 12_000);
  const off = k.bon(11, 'Siti', 5_000);
  off.voided = true;
  const paid = () => [...paidBonIds(k.sales, k.journals)];
  assert.deepEqual(paid(), []);
  k.pay(20, 'Budi', 10_000);
  assert.deepEqual(paid(), []);
  k.pay(30, 'Budi', 2_000);
  assert.deepEqual(paid(), [s.id]);
  k.post(40, 'move', unsettleLines(k.journals, s.id), { ref: s.id, meta: { act: 'unsettle' } });
  assert.deepEqual(paid(), []);
});
