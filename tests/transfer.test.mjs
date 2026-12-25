import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adminFor,
  customPlatform,
  DEFAULT_TARIFF,
  defaultFee,
  pairKey,
  PLATFORMS,
  readTariff,
  samePlatform,
  searchPlatforms,
  shortage,
  trxLines,
  trxMoney,
  trxTitle,
  validateTrx,
} from '../src/lib/transfer.ts';
import { isBalanced, walletDeltas } from '../src/lib/wallets.ts';

const P = (short) => PLATFORMS.find((p) => p.short === short);
const BSI = { name: 'BSI', kind: 'bank' };
const DANA = { name: 'Dana', kind: 'ewallet' };

test('admin bertingkat: e-wallet < 20.000 → 3.000; < 1 juta → 5.000; ≥ 1 juta → 10.000', () => {
  assert.equal(adminFor(15000, 'ewallet'), 3000);
  assert.equal(adminFor(19999, 'ewallet'), 3000);
  assert.equal(adminFor(20000, 'ewallet'), 5000);
  assert.equal(adminFor(15000, 'bank'), 5000, 'tarif kecil hanya untuk e-wallet');
  assert.equal(adminFor(999999, 'bank'), 5000);
  assert.equal(adminFor(1000000, 'bank'), 10000, 'tepat 1 juta = "1 juta ke atas"');
  assert.equal(adminFor(0, 'bank'), 0);
  assert.equal(adminFor(500000, 'bank', { ...DEFAULT_TARIFF, mid: 6000 }), 6000, 'tarif milik pemilik dipakai');
});

test('transfer 500.000 + admin 5.000, biaya 2.500: Laci +505.000, BSI −502.500, untung 2.500, seimbang', () => {
  const t = { kind: 'transfer', nominal: 500000, admin: 5000, cut: false, fee: 2500, walletId: 'bsi' };
  const lines = trxLines(t);
  assert.ok(isBalanced(lines));
  assert.deepEqual(walletDeltas(lines), { cash: 505000, bsi: -502500 });
  assert.equal(lines.find((l) => l.acc === 'revenue').amt, -5000, 'pendapatan = admin saja, nominal bukan pendapatan');
  assert.equal(lines.find((l) => l.acc === 'cogs').amt, 2500);
  assert.equal(trxMoney(t).profit, 2500);
});

test('transfer dipotong: pelanggan bayar 500.000, yang dikirim 495.000', () => {
  const t = { kind: 'transfer', nominal: 500000, admin: 5000, cut: true, fee: 0, walletId: 'bsi' };
  const m = trxMoney(t);
  assert.equal(m.customerPays, 500000);
  assert.equal(m.customerGets, 495000);
  assert.deepEqual(walletDeltas(trxLines(t)), { cash: 500000, bsi: -495000 });
  assert.ok(isBalanced(trxLines(t)));
});

test('tarik tunai 300.000 + admin 5.000: BSI +305.000, Laci −300.000, biaya 0 tidak jadi baris', () => {
  const t = { kind: 'withdraw', nominal: 300000, admin: 5000, cut: false, fee: 0, walletId: 'bsi' };
  const lines = trxLines(t);
  assert.ok(isBalanced(lines));
  assert.equal(lines.length, 3);
  assert.deepEqual(walletDeltas(lines), { bsi: 305000, cash: -300000 });
});

test('tarik tunai dipotong: pelanggan kirim 300.000, terima tunai 295.000', () => {
  const t = { kind: 'withdraw', nominal: 300000, admin: 5000, cut: true, fee: 0, walletId: 'bsi' };
  assert.deepEqual(walletDeltas(trxLines(t)), { bsi: 300000, cash: -295000 });
  assert.ok(isBalanced(trxLines(t)));
});

test('top-up DANA 15.000 dari DANA sendiri: admin 3.000, biaya 0, untung 3.000', () => {
  const p = P('DANA');
  assert.equal(adminFor(15000, p.kind), 3000);
  assert.equal(defaultFee('transfer', DANA, p), 0);
  const t = { kind: 'transfer', nominal: 15000, admin: 3000, cut: false, fee: 0, walletId: 'dana' };
  assert.deepEqual(walletDeltas(trxLines(t)), { cash: 18000, dana: -15000 });
});

test('biaya bank otomatis: sama platform 0, antarbank 2.500, pasangan lain = biaya terakhir atau 0', () => {
  assert.equal(defaultFee('transfer', BSI, P('BSI')), 0);
  assert.equal(defaultFee('transfer', BSI, P('BCA')), 2500);
  assert.equal(defaultFee('transfer', BSI, P('GoPay')), 0, 'tarif e-wallet tidak ditulis di kode');
  assert.equal(defaultFee('transfer', BSI, P('GoPay'), 1000), 1000, 'pakai biaya terakhir pasangan ini');
  assert.equal(defaultFee('transfer', BSI, P('BSI'), 1000), 0, 'sama platform selalu 0');
  assert.equal(defaultFee('withdraw', BSI, P('BCA')), 0, 'uang masuk biasanya tanpa biaya');
});

test('platform sama dikenali dari nama dompet: "Dana" = DANA, "BSI" = BSI, "Bank Aceh" = Bank Aceh Syariah', () => {
  assert.ok(samePlatform({ name: 'Dana' }, P('DANA')));
  assert.ok(samePlatform({ name: 'bsi' }, P('BSI')));
  assert.ok(samePlatform({ name: 'Bank Aceh' }, P('Bank Aceh')));
  assert.ok(samePlatform({ name: 'Bank Syariah Indonesia' }, P('BSI')), 'nama lengkap tanpa (BSI) — dompet Nuril');
  assert.ok(samePlatform({ name: 'Bank Rakyat Indonesia' }, P('BRI')));
  assert.equal(defaultFee('transfer', { name: 'Bank Syariah Indonesia', kind: 'bank' }, P('BSI')), 0);
  assert.ok(!samePlatform({ name: 'BSI' }, P('BCA Syariah')));
  assert.ok(!samePlatform({ name: 'Mandiri' }, P('Mega Syariah')));
});

test('cari platform: nama lengkap atau singkatan, tanpa peduli huruf besar; ketik sendiri bila tidak ada', () => {
  assert.equal(searchPlatforms('bca')[0].short, 'BCA');
  assert.ok(searchPlatforms('rakyat').some((p) => p.short === 'BRI'));
  assert.ok(searchPlatforms('gopay').every((p) => p.kind === 'ewallet'));
  assert.equal(searchPlatforms('').length, PLATFORMS.length);
  assert.equal(searchPlatforms('xyzbank').length, 0);
  assert.deepEqual(customPlatform('  Bank Kampung  '), { name: 'Bank Kampung', short: 'Bank Kampung', kind: 'bank' });
  assert.equal(new Set(PLATFORMS.map((p) => p.short.toLowerCase())).size, PLATFORMS.length, 'singkatan unik');
});

test('validasi: nominal, dompet, tujuan wajib; admin dipotong harus < nominal', () => {
  const ok = { kind: 'transfer', nominal: 50000, admin: 5000, cut: false, fee: 0, walletId: 'bsi' };
  assert.equal(validateTrx(ok, P('BCA')), null);
  assert.match(validateTrx({ ...ok, nominal: 0 }, P('BCA')), /nominal/);
  assert.match(validateTrx({ ...ok, walletId: '' }, P('BCA')), /dompet/);
  assert.match(validateTrx({ ...ok, walletId: 'cash' }, P('BCA')), /Laci/);
  assert.match(validateTrx(ok, null), /tujuan/);
  assert.match(validateTrx({ ...ok, kind: 'withdraw' }, null), /asal/);
  assert.match(validateTrx({ ...ok, cut: true, admin: 50000 }, P('BCA')), /lebih kecil/);
});

test('peringatan saldo: transfer cek dompet (nominal + biaya), tarik tunai cek Laci; tidak cukup → nama & sisa', () => {
  const t = { kind: 'transfer', nominal: 15000, admin: 3000, cut: false, fee: 0, walletId: 'dana' };
  assert.deepEqual(shortage(t, { name: 'Dana', balance: 10000 }, { name: 'Laci tunai', balance: 0 }), { name: 'Dana', balance: 10000 });
  assert.equal(shortage(t, { name: 'Dana', balance: 15000 }, undefined), null, 'pas = cukup');
  const bank = { kind: 'transfer', nominal: 500000, admin: 5000, cut: false, fee: 2500, walletId: 'bsi' };
  assert.ok(shortage(bank, { name: 'BSI', balance: 501000 }, undefined), 'biaya bank ikut dihitung');
  const w = { kind: 'withdraw', nominal: 300000, admin: 5000, cut: true, fee: 0, walletId: 'bsi' };
  assert.equal(shortage(w, { name: 'BSI', balance: 0 }, { name: 'Laci tunai', balance: 295000 }), null, 'laci keluar 295.000');
  assert.deepEqual(shortage(w, undefined, { name: 'Laci tunai', balance: 200000 }), { name: 'Laci tunai', balance: 200000 });
});

test('judul, kunci pasangan, dan tarif dari dokumen usaha', () => {
  assert.equal(trxTitle('transfer', 500000, P('BCA')), 'Transfer 500.000 ke BCA');
  assert.equal(trxTitle('withdraw', 300000, P('GoPay')), 'Tarik tunai 300.000 dari GoPay');
  assert.equal(pairKey('transfer', 'bsi', P('GoPay')), 'transfer:bsi:gopay');
  assert.deepEqual(readTariff(undefined), DEFAULT_TARIFF);
  assert.deepEqual(readTariff({ mid: 6000, high: -1, small: 2.5 }), { ...DEFAULT_TARIFF, mid: 6000 });
});

test('diskon admin: pelanggan bayar admin − diskon, pendapatan tetap penuh, diskon di akun kontra', () => {
  const t = { kind: 'transfer', nominal: 500000, admin: 5000, cut: false, fee: 2500, walletId: 'bsi', discount: 2000 };
  const m = trxMoney(t);
  assert.equal(m.customerPays, 503000);
  assert.equal(m.charged, 3000);
  assert.equal(m.profit, 500);
  const lines = trxLines(t);
  assert.equal(lines.reduce((s, l) => s + l.amt, 0), 0);
  assert.deepEqual(Object.fromEntries(lines.map((l) => [l.acc, l.amt])), { 'w:cash': 503000, 'w:bsi': -502500, discount: 2000, revenue: -5000, cogs: 2500 });
  // Bebas admin, dipotong dari nominal: pelanggan menerima nominal utuh.
  const free = trxMoney({ kind: 'withdraw', nominal: 300000, admin: 5000, cut: true, fee: 0, walletId: 'dana', discount: 5000 });
  assert.equal(free.customerGets, 300000);
  assert.equal(free.profit, 0);
  assert.equal(validateTrx({ ...t, discount: 6000 }, { name: 'BCA', short: 'BCA', kind: 'bank' }), 'Diskon tidak boleh lebih besar dari admin.');
});

test('tarik tunai, admin terpisah tunai: dompet +50.000, Laci −45.000 (keluar 50.000, masuk 5.000)', () => {
  const t = { kind: 'withdraw', nominal: 50000, admin: 5000, cut: false, fee: 0, walletId: 'bsi', adminTo: 'cash' };
  const m = trxMoney(t);
  assert.deepEqual([m.customerPays, m.customerGets, m.profit], [50000, 50000, 5000]);
  assert.deepEqual(walletDeltas(trxLines(t)), { bsi: 50000, cash: -45000 });
  assert.deepEqual(trxLines(t), trxLines({ ...t, adminTo: undefined, cut: true }), 'jurnalnya sama dengan Dipotong');
  assert.ok(isBalanced(trxLines(t)));
});

test('tarik tunai, admin terpisah lewat DANA: BSI +50.000, DANA +5.000, Laci −50.000; diskon & biaya bank tetap seimbang', () => {
  const t = { kind: 'withdraw', nominal: 50000, admin: 5000, cut: false, fee: 0, walletId: 'bsi', adminTo: 'dana' };
  assert.deepEqual(walletDeltas(trxLines(t)), { bsi: 50000, dana: 5000, cash: -50000 });
  assert.ok(isBalanced(trxLines(t)));
  const d = { ...t, discount: 1000, fee: 500 };
  assert.deepEqual(walletDeltas(trxLines(d)), { bsi: 49500, dana: 4000, cash: -50000 });
  assert.equal(trxMoney(d).profit, 3500);
  assert.ok(isBalanced(trxLines(d)));
  assert.equal(validateTrx({ ...t, nominal: 5000 }, P('BSI') ?? P('DANA')), null, 'admin terpisah boleh sebesar nominal');
});

test('transfer, admin terpisah: laci terima nominal pas, dompet kirim pas, admin ke tempat pilihan', () => {
  const t = { kind: 'transfer', nominal: 50000, admin: 5000, cut: false, fee: 2500, walletId: 'bsi', adminTo: 'dana' };
  const m = trxMoney(t);
  assert.deepEqual([m.customerPays, m.customerGets, m.profit], [50000, 50000, 2500]);
  assert.deepEqual(walletDeltas(trxLines(t)), { cash: 50000, bsi: -52500, dana: 5000 });
  assert.deepEqual(walletDeltas(trxLines({ ...t, adminTo: 'bsi' })), { cash: 50000, bsi: -47500 }, 'admin ke dompet pengirim');
  assert.deepEqual(walletDeltas(trxLines({ ...t, discount: 1000 })), { cash: 50000, bsi: -52500, dana: 4000 });
  assert.deepEqual(trxLines({ ...t, adminTo: 'cash' }), trxLines({ ...t, adminTo: undefined }), 'admin tunai: jurnalnya sama dengan Ditambah');
  for (const adminTo of ['cash', 'bsi', 'dana']) assert.ok(isBalanced(trxLines({ ...t, adminTo, discount: 1000 })));
  assert.ok(shortage(t, { name: 'BSI', balance: 52000 }, undefined), 'biaya bank tetap dihitung');
});
