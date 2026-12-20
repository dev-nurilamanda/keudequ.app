import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isBalanced,
  canSetOpening,
  describe,
  ownerLines,
  validateOwner,
  isLow,
  journalId,
  moveLines,
  openingLines,
  reverseLines,
  saleLines,
  totalBalance,
  validateMove,
  walletDeltas,
  walletRows,
} from '../src/lib/wallets.ts';

const w = (id, name, kind, balance = 0, extra = {}) => ({ id, name, kind, payable: true, source: kind === 'server', balance, opened: true, active: true, order: 0, ...extra });
const WALLETS = [w('cash', 'Laci tunai', 'cash', 1245000), w('bsi', 'BSI', 'bank', 1502900), w('dgp', 'Digipos', 'server', 412500), w('wk', 'WeKios', 'server', 25000, { lowAt: 50000 })];

test('saldo awal: Dompet (D) / Modal pemilik (K), seimbang, bukan pendapatan', () => {
  const l = openingLines('dana', 250000);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { dana: 250000 });
  assert.ok(!l.some((x) => x.acc === 'revenue'));
});

test('jual pulsa Digipos tunai: laci +jual, Digipos −modal, total dompet naik = untung', () => {
  const l = saleLines({ total: 12000, paymentMethod: 'cash', items: [{ cost: 10300, qty: 1, source: 'digipos ' }] }, WALLETS);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { cash: 12000, dgp: -10300 });
  const naik = Object.values(walletDeltas(l)).reduce((a, b) => a + b, 0);
  assert.equal(naik, 1700);
});

test('jual barang (sumber bukan dompet) via BSI: modal keluar dari Persediaan', () => {
  const l = saleLines({ total: 25000, paymentMethod: 'account', accountId: 'bsi', items: [{ cost: 10000, qty: 2, source: 'Grosir' }] }, WALLETS);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { bsi: 25000 });
  assert.equal(l.find((x) => x.acc === 'stock').amt, -20000);
});

test('dompet tanpa izin sumber modal TIDAK dipotong walau namanya sama', () => {
  const l = saleLines({ total: 12000, paymentMethod: 'cash', items: [{ cost: 10000, qty: 1, source: 'BSI' }] }, WALLETS);
  assert.deepEqual(walletDeltas(l), { cash: 12000 });
  assert.equal(l.find((x) => x.acc === 'stock').amt, -10000);
});

test('utang: masuk Piutang, bukan dompet', () => {
  const l = saleLines({ total: 45000, paymentMethod: 'debt', items: [{ cost: 38500, qty: 1, source: 'WeKios' }] }, WALLETS);
  assert.ok(isBalanced(l));
  assert.equal(l.find((x) => x.acc === 'receivable').amt, 45000);
  assert.deepEqual(walletDeltas(l), { wk: -38500 });
});

test('dompet bayar belum ada → tidak dijurnal (null), bukan jurnal salah', () => {
  assert.equal(saleLines({ total: 1, paymentMethod: 'account', accountId: 'hilang', items: [] }, WALLETS), null);
  assert.equal(saleLines({ total: 1, paymentMethod: 'cash', items: [] }, []), null);
});

test('banyak sumber modal tetap ≤ 6 baris & seimbang', () => {
  const extra = [w('a', 'A', 'server'), w('b', 'B', 'server'), w('c', 'C', 'server'), w('d', 'D', 'server')];
  const items = ['A', 'B', 'C', 'D', 'Grosir'].map((source, i) => ({ cost: 1000 * (i + 1), qty: 1, source }));
  const l = saleLines({ total: 20000, paymentMethod: 'cash', items }, [...WALLETS, ...extra]);
  assert.ok(isBalanced(l), JSON.stringify(l));
  assert.ok(l.length <= 6);
});

test('batal = jurnal kebalikan, efek saldo nol', () => {
  const l = saleLines({ total: 12000, paymentMethod: 'cash', items: [{ cost: 10300, qty: 1, source: 'Digipos' }] }, WALLETS);
  const r = reverseLines(l);
  assert.ok(isBalanced(r));
  const sum = {};
  for (const x of [...l, ...r]) sum[x.acc] = (sum[x.acc] ?? 0) + x.amt;
  assert.ok(Object.values(sum).every((v) => v === 0));
});

test('pindah saldo laci → BSI 500.000: total uang tidak berubah', () => {
  const l = moveLines('cash', 'bsi', 500000);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { bsi: 500000, cash: -500000 });
});

test('pindah dengan biaya admin 2.500: asal −502.500, biaya jadi beban', () => {
  const l = moveLines('bsi', 'dgp', 500000, 2500);
  assert.ok(isBalanced(l));
  assert.deepEqual(walletDeltas(l), { dgp: 500000, bsi: -502500 });
  assert.equal(l.find((x) => x.acc === 'fee').amt, 2500);
});

test('jurnal tidak seimbang / pecahan ditolak', () => {
  assert.ok(!isBalanced([{ acc: 'w:bsi', amt: 300000 }, { acc: 'fee', amt: 5000 }, { acc: 'w:cash', amt: -300000 }]));
  assert.ok(!isBalanced([{ acc: 'w:a', amt: 0.5 }, { acc: 'w:b', amt: -0.5 }]));
  assert.ok(!isBalanced([{ acc: 'w:a', amt: 0 }]));
});

test('mutasi BSI: saldo sesudah tiap mutasi dihitung mundur (draf Dompet)', () => {
  const j = (id, at, lines) => ({ id, at, day: 'x', kind: 'move', note: '', lines, wallets: [] });
  const rows = walletRows(
    [
      j('1', 1, openingLines('bsi', 1177900)),
      j('2', 2, moveLines('cash', 'bsi', 500000)),
      j('3', 3, [{ acc: 'w:bsi', amt: 22500 }, { acc: 'revenue', amt: -22500 }]),
      j('4', 4, [{ acc: 'w:bsi', amt: 305000 }, { acc: 'w:cash', amt: -300000 }, { acc: 'revenue', amt: -5000 }]),
      j('5', 5, moveLines('bsi', 'bri', 500000, 2500)),
      j('6', 6, moveLines('cash', 'dgp', 1)), // tidak menyentuh BSI
    ],
    'bsi',
    1502900,
  );
  assert.deepEqual(rows.map((r) => [r.amount, r.after]), [
    [-502500, 1502900],
    [305000, 2005400],
    [22500, 1700400],
    [500000, 1677900],
    [1177900, 1177900],
  ]);
});

test('total & saldo menipis', () => {
  assert.equal(totalBalance(WALLETS), 3185400);
  assert.ok(isLow(WALLETS[3]));
  assert.ok(!isLow(WALLETS[2]));
});

test('pindah: tidak boleh ke dompet sama / melebihi saldo', () => {
  assert.match(validateMove(WALLETS[0], WALLETS[0], 1, 0), /tidak boleh sama/);
  assert.match(validateMove(WALLETS[3], WALLETS[1], 25000, 1), /tidak cukup/);
  assert.equal(validateMove(WALLETS[0], WALLETS[1], 500000, 0), null);
});

test('ID jurnal terurut waktu', () => {
  assert.ok(journalId(999, 'b') < journalId(1000, 'a'));
  assert.ok(journalId(1766000000000, 'x') < journalId(1766000000001, 'a'));
});

test('tombol Isi saldo awal: belum diisi, atau dompet baru tanpa mutasi (saldo awal dikosongkan saat dibuat)', () => {
  assert.equal(canSetOpening({ opened: false, active: true }, 3), true, 'dompet bawaan belum diisi');
  assert.equal(canSetOpening({ opened: true, active: true }, 0), true, 'BSI Nuril: dibuat kosong, belum ada mutasi');
  assert.equal(canSetOpening({ opened: true, active: true }, 2), false, 'sudah ada mutasi');
  assert.equal(canSetOpening({ opened: true, active: true }, null), false, 'mutasi belum dimuat');
  assert.equal(canSetOpening({ opened: true, active: false }, 0), false, 'dompet nonaktif');
});

test('tambah modal: Dompet (D) / Modal pemilik (K); prive: Prive (D) / Dompet (K); untung tidak tersentuh', () => {
  const cap = ownerLines('capital', 'bsi', 500000);
  assert.ok(isBalanced(cap));
  assert.deepEqual(walletDeltas(cap), { bsi: 500000 });
  assert.equal(cap.find((l) => l.acc === 'equity').amt, -500000);
  const drw = ownerLines('drawing', 'cash', 100000);
  assert.ok(isBalanced(drw));
  assert.deepEqual(walletDeltas(drw), { cash: -100000 });
  assert.equal(drw.find((l) => l.acc === 'drawing').amt, 100000);
  for (const l of [...cap, ...drw]) assert.ok(!['revenue', 'cogs', 'fee'].includes(l.acc), 'bukan pendapatan / beban');
  assert.deepEqual(ownerLines('capital', 'bsi', 0), []);
  assert.equal(validateOwner(undefined, 1), 'Pilih dompet.');
  assert.equal(validateOwner(WALLETS[0], 0), 'Isi jumlah.');
  assert.equal(validateOwner(WALLETS[0], 1000), null);
  const j = (kind, note) => ({ id: 'x', day: '2026-12-20', at: 1, kind, note, lines: [], wallets: [] });
  assert.deepEqual(describe(j('drawing', 'Belanja dapur'), 'cash', -100000), { title: 'Ambil pribadi', sub: 'Belanja dapur' });
  assert.deepEqual(describe(j('capital', 'Uang pribadi masuk'), 'bsi', 500000), { title: 'Tambah modal', sub: 'Uang pribadi masuk' });
});
