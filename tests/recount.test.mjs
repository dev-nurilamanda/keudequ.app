import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recount, recountPlan } from '../src/lib/recount.ts';

const pulsa = (day, extra = {}) => ({
  day,
  items: [{ productId: 'p1', name: 'Pulsa Telkomsel 10.000', type: 'digital', price: 12000, cost: 10300, qty: 1 }],
  total: 12000,
  profit: 1700,
  paymentMethod: 'cash',
  voided: false,
  ...extra,
});

// Data uji Nuril (ekspor 18 Des): 3 penjualan Sah, Terjual tersimpan 2.
const nuril = [pulsa('2026-12-17'), pulsa('2026-12-18'), pulsa('2026-12-18')];
const products = [
  { id: 'p1', name: 'Pulsa Telkomsel 10.000', sold: 2 },
  { id: 'p2', name: 'Contoh', sold: 0 },
];
const day = (total, count, profit, byMethod, voided = 0) => ({ total, count, profit, byMethod, voided });

test('Given ekspor Nuril, Then Terjual Pulsa dibetulkan 2 → 3, produk lain tidak disentuh', () => {
  const plan = recountPlan(nuril, products, {
    '2026-12-17': day(12000, 1, 1700, { cash: 12000 }),
    '2026-12-18': day(24000, 2, 3400, { cash: 24000 }),
  });
  assert.deepEqual(plan.products, [{ id: 'p1', name: 'Pulsa Telkomsel 10.000', from: 2, to: 3 }]);
  assert.deepEqual(plan.days, []);
});

test('Given ringkasan hari hilang, Then dibuat dari penjualan', () => {
  const plan = recountPlan(nuril, products, { '2026-12-18': day(24000, 2, 3400, { cash: 24000 }) });
  assert.equal(plan.days.length, 1);
  assert.equal(plan.days[0].day, '2026-12-17');
  assert.equal(plan.days[0].from, null);
  assert.deepEqual(plan.days[0].to, day(12000, 1, 1700, { cash: 12000 }));
});

test('Given transaksi dibatalkan, Then tidak dihitung di Terjual maupun ringkasan', () => {
  const { sold, days } = recount([pulsa('2026-12-18'), pulsa('2026-12-18', { voided: true })]);
  assert.equal(sold.p1, 1);
  assert.deepEqual(days['2026-12-18'], day(12000, 1, 1700, { cash: 12000 }, 1));
});

test('Given ringkasan tanpa penjualan Sah, Then dinolkan', () => {
  const plan = recountPlan([], [], { '2026-12-10': day(5000, 1, 500, { cash: 5000 }) });
  assert.deepEqual(plan.days[0].to, day(0, 0, 0, {}));
});

test('byMethod: akun pakai acc_<id>, kunci bernilai 0 dianggap sama dengan tidak ada', () => {
  const s = pulsa('2026-12-18', { paymentMethod: 'account', accountId: 'bsi' });
  const plan = recountPlan([s], [], { '2026-12-18': day(12000, 1, 1700, { acc_bsi: 12000, cash: 0 }) });
  assert.deepEqual(plan.days, []);
});

test('Satu penjualan berisi beberapa barang dan jumlah > 1', () => {
  const s = {
    ...pulsa('2026-12-18'),
    items: [
      { productId: 'a', name: 'Casing', type: 'goods', price: 25000, qty: 2 },
      { productId: 'b', name: 'Kabel', type: 'goods', price: 15000, qty: 1 },
    ],
  };
  assert.deepEqual(recount([s, s]).sold, { a: 4, b: 2 });
});
