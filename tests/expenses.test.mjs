import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addExpenseType,
  expenseLines,
  expenseSummary,
  feeSource,
  expenseTypes,
  readExpenseTypes,
  validateExpense,
} from '../src/lib/expenses.ts';
import { isBalanced, walletDeltas } from '../src/lib/wallets.ts';

const J = (id, kind, day, lines, extra = {}) => ({ id, kind, day, at: Date.parse(day + 'T10:00:00'), note: '', lines, wallets: [], ...extra });

test('catat pengeluaran: Beban (D) / Dompet (K), seimbang, saldo dompet berkurang', () => {
  const l = expenseLines('listrik', 'cash', 300000);
  assert.deepEqual(l, [{ acc: 'expense:listrik', amt: 300000 }, { acc: 'w:cash', amt: -300000 }]);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { cash: -300000 });
  assert.deepEqual(expenseLines('listrik', 'cash', 0), []);
});

test('validasi pengeluaran', () => {
  const w = { id: 'cash', name: 'Laci tunai', balance: 100 };
  assert.equal(validateExpense(undefined, w, 10), 'Pilih jenis pengeluaran.');
  assert.equal(validateExpense('listrik', undefined, 10), 'Pilih dompet pembayar.');
  assert.equal(validateExpense('listrik', w, 0), 'Isi jumlah.');
  assert.equal(validateExpense('listrik', w, 10), null);
});

test('jenis: bawaan + tambahan pemilik, "Lainnya" selalu terakhir', () => {
  const custom = readExpenseTypes([{ id: 'cab12', name: 'Iuran keamanan' }, { id: 'x', name: '' }, 'rusak']);
  assert.deepEqual(custom, [{ id: 'cab12', name: 'Iuran keamanan' }]);
  const all = expenseTypes(custom);
  assert.equal(all[0].name, 'Sewa kios');
  assert.equal(all.at(-1).name, 'Lainnya');
  assert.ok(all.some((t) => t.name === 'Iuran keamanan'));
  assert.deepEqual(readExpenseTypes(undefined), []);
});

test('tambah jenis: tolak kosong, kembar (abaikan huruf besar), dan terlalu banyak', () => {
  assert.equal(addExpenseType([], '  ', 'a1').error, 'Nama jenis wajib diisi.');
  assert.equal(addExpenseType([], 'listrik', 'a1').error, 'Jenis "Listrik" sudah ada.');
  const ok = addExpenseType([], ' Iuran RT ', 'cq1');
  assert.deepEqual(ok.list, [{ id: 'cq1', name: 'Iuran RT' }]);
  assert.equal(addExpenseType(ok.list, 'iuran rt', 'cq2').error, 'Jenis "Iuran RT" sudah ada.');
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: `J${i}` }));
  assert.equal(addExpenseType(many, 'Baru', 'cz').error, 'Maksimal 12 jenis tambahan.');
});

test('ringkasan bulan: total, per jenis (terbesar dulu), biaya admin Pindah saldo ikut, yang dibatalkan tidak dihitung', () => {
  const journals = [
    J('1', 'expense', '2026-12-01', expenseLines('sewa', 'cash', 750000)),
    J('2', 'expense', '2026-12-20', expenseLines('listrik', 'cash', 300000)),
    J('3', 'expense', '2026-12-20', expenseLines('listrik', 'cash', 50000)),
    // salah catat → dibatalkan pemilik (jurnal balik)
    J('4', 'unexpense', '2026-12-21', [{ acc: 'expense:listrik', amt: -50000 }, { acc: 'w:cash', amt: 50000 }], { ref: '3' }),
    // pindah saldo dengan biaya admin bank 2.500
    J('5', 'move', '2026-12-05', [{ acc: 'w:bsi', amt: 100000 }, { acc: 'fee', amt: 2500 }, { acc: 'w:cash', amt: -102500 }]),
    J('6', 'move', '2026-12-06', [{ acc: 'w:bsi', amt: 100000 }, { acc: 'w:cash', amt: -100000 }]),
    // bulan lain & jenis yang sudah dihapus pemilik (nama dari meta)
    J('7', 'expense', '2026-11-30', expenseLines('sewa', 'cash', 750000)),
    J('8', 'expense', '2026-12-10', expenseLines('cold', 'cash', 10000), { meta: { cat: 'Iuran lama' } }),
  ];
  const s = expenseSummary(journals, '2026-12', expenseTypes([]));
  assert.equal(s.total, 750000 + 300000 + 2500 + 10000);
  assert.deepEqual(
    s.byType.map((t) => [t.name, t.amount]),
    [['Sewa kios', 750000], ['Listrik', 300000], ['Iuran lama', 10000], ['Biaya admin', 2500]],
  );
  // baris: terbaru dulu, yang batal tetap tampil (jejak) tapi ditandai
  assert.deepEqual(s.rows.map((r) => [r.j.id, r.voided]), [['3', true], ['2', false], ['8', false], ['5', false], ['1', false]]);
  assert.equal(s.rows.find((r) => r.j.id === '5').name, 'Biaya admin');
  assert.equal(s.rows.find((r) => r.j.id === '5').walletId, 'cash');
});

test('biaya admin menyebut untuk pindah apa: tujuan, jumlah, catatan; jurnal lama tanpa nama tetap aman', () => {
  const lines = [{ acc: 'w:b', amt: 250000 }, { acc: 'fee', amt: 2000 }, { acc: 'w:a', amt: -252000 }];
  const mv = (extra) => J('m', 'move', '2026-12-23', lines, extra);
  assert.deepEqual(feeSource(mv({ meta: { from: 'ShopeePay', to: 'Bank Syariah Indonesia (BSI)' }, note: 'Isi saldo' })), { from: 'ShopeePay', to: 'BSI', amount: 250000, note: 'Isi saldo', by: '' });
  assert.deepEqual(feeSource(mv({ meta: undefined, note: 'Biaya admin 2000' })), { from: '', to: '', amount: 250000, note: '', by: '' }, 'yang lama tidak menebak siapa yang memotong');
  assert.equal(feeSource(mv({ meta: { from: 'ShopeePay', to: 'Server B', feeBy: 'Server B' } })).by, 'Server B');
});
