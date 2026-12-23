import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isBalanced,
  canSetOpening,
  opensOnOwnerMoney,
  describe,
  feeTaker,
  ownerLines,
  ownerSummary,
  shiftMonth,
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

test('8 sumber modal: semua saldonya terpotong; lebih dari itu tetap seimbang', () => {
  const names = [...'ABCDEFGHI'];
  const extra = names.map((n) => w(n.toLowerCase(), n, 'server'));
  const items = names.slice(0, 8).map((source, i) => ({ cost: 1000 * (i + 1), qty: 1, source }));
  const l = saleLines({ total: 40000, discount: 1000, paymentMethod: 'cash', items }, [...WALLETS, ...extra]);
  const cut = walletDeltas(l);
  names.slice(0, 8).forEach((n, i) => assert.equal(cut[n.toLowerCase()], -1000 * (i + 1)));
  const nine = saleLines({ total: 40000, discount: 1000, paymentMethod: 'cash', items: [...items, { cost: 100, qty: 1, source: 'I' }] }, [...WALLETS, ...extra]);
  assert.ok(isBalanced(nine), JSON.stringify(nine));
  assert.ok(isBalanced(l), JSON.stringify(l));
  assert.equal(l.length, 12);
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
  assert.equal(canSetOpening({ opened: false, active: true, balance: 0 }, 3), true, 'dompet bawaan belum diisi');
  assert.equal(canSetOpening({ opened: true, active: true, balance: 0 }, 0), true, 'BSI Nuril: dibuat kosong, belum ada mutasi');
  assert.equal(canSetOpening({ opened: true, active: true, balance: 0 }, 2), false, 'sudah ada mutasi');
  assert.equal(canSetOpening({ opened: true, active: true, balance: 0 }, null), false, 'mutasi belum dimuat');
  assert.equal(canSetOpening({ opened: true, active: false, balance: 0 }, 0), false, 'dompet nonaktif');
  assert.equal(canSetOpening({ opened: true, active: true, balance: 500_000 }, 0), false, 'lama diam tapi bersaldo: jangan terisi dua kali');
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

test('diskon penjualan: Dompet (D) bersih + Diskon (D) / Pendapatan (K) penuh; sumber modal maks 2', () => {
  const lines = saleLines({ total: 10000, discount: 2000, paymentMethod: 'cash', items: [{ cost: 10300, qty: 1, source: 'Digipos' }] }, WALLETS);
  assert.ok(isBalanced(lines));
  const by = Object.fromEntries(lines.map((l) => [l.acc, l.amt]));
  assert.equal(by['w:cash'], 10000);
  assert.equal(by.discount, 2000);
  assert.equal(by.revenue, -12000);
  // Tanpa diskon: tidak ada baris discount.
  const plain = saleLines({ total: 12000, paymentMethod: 'cash', items: [] }, WALLETS);
  assert.ok(!plain.some((l) => l.acc === 'discount'));
  // 4 sumber berbeda + diskon tetap ≤ 6 baris.
  const many = saleLines({
    total: 1, discount: 1, paymentMethod: 'cash',
    items: ['A', 'B', 'C', 'D'].map((s, i) => ({ cost: 100 * (i + 1), qty: 1, source: s })),
  }, WALLETS);
  assert.ok(many.length <= 6 && isBalanced(many));
});

test('ownerSummary: prive & modal masuk per bulan, prive sejak awal tahun, abaikan jurnal lain', () => {
  const j = (id, day, kind, lines, at) => ({ id, day, at, kind, note: '', lines, wallets: [] });
  const list = [
    j('a', '2026-11-05', 'drawing', [{ acc: 'drawing', amt: 200000 }, { acc: 'w:cash', amt: -200000 }], 1),
    j('b', '2026-12-20', 'opening', [{ acc: 'w:bsi', amt: 500000 }, { acc: 'equity', amt: -500000 }], 3),
    j('c', '2026-12-20', 'drawing', [{ acc: 'drawing', amt: 500000 }, { acc: 'w:cash', amt: -500000 }], 2),
    j('d', '2026-12-20', 'sale', [{ acc: 'w:cash', amt: 12000 }, { acc: 'revenue', amt: -12000 }], 4),
    j('e', '2025-12-01', 'drawing', [{ acc: 'drawing', amt: 999 }, { acc: 'w:cash', amt: -999 }], 0),
  ];
  const s = ownerSummary(list, '2026-12');
  assert.equal(s.drawn, 500000);
  assert.equal(s.capital, 500000);
  assert.equal(s.drawnYear, 700000);
  assert.deepEqual(s.rows.map((r) => [r.j.id, r.amount, r.walletId]), [['b', 500000, 'bsi'], ['c', -500000, 'cash']]);
  assert.equal(ownerSummary(list, '2026-11').drawnYear, 200000);
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
});

test('tambah modal ke dompet yang saldo awalnya belum diisi = saldo awal Rp0 (temuan Nuril 20 Des)', () => {
  // Given Laci tunai belum diisi saldo awal (mis. setelah Hapus data), When pemilik Tambah modal 4.000.000,
  // Then dompet dianggap sudah dibuka: peringatan "Ada saldo awal yang belum diisi" hilang.
  assert.equal(opensOnOwnerMoney({ opened: false }, 'capital'), true);
  assert.equal(opensOnOwnerMoney({ opened: true }, 'capital'), false, 'sudah dibuka, tidak perlu ditulis lagi');
  assert.equal(opensOnOwnerMoney({ opened: false }, 'drawing'), false, 'ambil pribadi bukan awal pencatatan');
});

test('pindah saldo: catatan sendiri tampil di kedua dompet (permintaan Nuril 21 Des)', () => {
  const mv = (note, fee = 0) => ({
    id: 'm', at: 1, day: 'x', kind: 'move', note, wallets: [],
    lines: moveLines('cash', 'bsi', 2500000, fee), meta: { from: 'Laci tunai', to: 'Bank Syariah Indonesia (BSI)' },
  });
  // Given catatan "Setor hasil jualan minggu ini", Then tampil di BSI (masuk) dan Laci tunai (keluar).
  assert.deepEqual(describe(mv('Setor hasil jualan minggu ini'), 'bsi', 2500000), { title: 'Dari Laci tunai', sub: 'Setor hasil jualan minggu ini' });
  assert.deepEqual(describe(mv('Setor hasil jualan minggu ini'), 'cash', -2500000), { title: 'Ke Bank Syariah Indonesia (BSI)', sub: 'Setor hasil jualan minggu ini' });
  assert.deepEqual(describe(mv('Setor', 2500), 'cash', -2502500), { title: 'Ke Bank Syariah Indonesia (BSI)', sub: 'Setor + admin 2.500' });
  // Catatan kosong & jurnal lama ("Biaya admin 2500" otomatis) → "Pindah saldo", jumlah adminnya terlihat.
  assert.deepEqual(describe(mv(''), 'bsi', 2500000), { title: 'Dari Laci tunai', sub: 'Pindah saldo' });
  assert.deepEqual(describe(mv('Biaya admin 2500', 2500), 'cash', -2502500), { title: 'Ke Bank Syariah Indonesia (BSI)', sub: 'Pindah saldo + admin 2.500' });
});

test('barang fisik otomatis memotong dompet Persediaan; sumber yang dipilih, digital, dan kios tanpa dompet itu tidak berubah', () => {
  const w = (id, name, kind, over = {}) => ({ id, name, kind, balance: 0, active: true, payable: false, source: kind === 'server', opened: true, order: 0, ...over });
  const base = [w('cash', 'Laci tunai', 'cash'), w('dg', 'Server A', 'server')];
  const shelf = w('rak', 'persediaan ', 'server');
  const cut = (item, wallets) =>
    saleLines({ total: 15_000, paymentMethod: 'cash', items: [{ cost: 12_000, qty: 1, ...item }] }, wallets).find((l) => l.amt === -12_000).acc;

  assert.equal(cut({ type: 'goods' }, [...base, shelf]), 'w:rak');
  assert.equal(cut({ type: 'goods', source: 'Grosir Pasar' }, [...base, shelf]), 'w:rak', 'nama toko grosir bukan dompet');
  assert.equal(cut({ type: 'goods', source: 'Server A' }, [...base, shelf]), 'w:dg', 'pilihan pemilik tetap dipakai');
  const goods = w('brg', 'Rak depan', 'goods', { source: true });
  assert.equal(cut({ type: 'goods' }, [...base, goods]), 'w:brg', 'jenis Barang dikenali apa pun namanya');
  assert.equal(cut({ type: 'goods' }, [...base, shelf, goods]), 'w:brg');
  assert.equal(totalBalance([{ ...base[0], balance: 437_000 }, { ...goods, balance: 600_000 }]), 437_000, 'barang bukan uang');
  assert.equal(cut({ type: 'digital' }, [...base, shelf]), 'stock', 'digital tidak pernah memotong barang di rak');
  assert.equal(cut({ type: 'goods' }, base), 'stock', 'tanpa dompet Persediaan: seperti dulu');
  assert.equal(cut({ type: 'goods' }, [...base, { ...shelf, active: false }]), 'stock');
  assert.equal(cut({ type: 'goods' }, [...base, { ...shelf, source: false }]), 'stock');

  // Kulakan 600.000 lalu laku satu: modal usaha naik hanya sebesar untungnya.
  const bal = { cash: 4_037_000, rak: 0 };
  const post = (lines) => Object.entries(walletDeltas(lines)).forEach(([id, a]) => (bal[id] += a));
  post(moveLines('cash', 'rak', 600_000, 0));
  const sale = saleLines({ total: 15_000, paymentMethod: 'cash', items: [{ type: 'goods', cost: 12_000, qty: 1 }] }, [...base, shelf]);
  post(sale);
  assert.deepEqual(bal, { cash: 3_452_000, rak: 588_000 });
  post(reverseLines(sale));
  assert.deepEqual(bal, { cash: 3_437_000, rak: 600_000 }, 'batal mengembalikan keduanya');
});

test('yang memotong admin: nama dompet, bukan uang tunai (yang memungut tempat setornya)', () => {
  assert.equal(feeTaker(WALLETS[1], 'Asal'), 'BSI');
  assert.equal(feeTaker(WALLETS[0], 'Asal'), 'Agen / loket');
  assert.equal(feeTaker(undefined, 'Tujuan'), 'Tujuan');
});
