import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, periodRange, periodSlug, productsCsv, salesCsv, splitDiscount } from '../src/lib/export.ts';

const lines = (csv) => csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
const at = (y, m, d, h = 10, min = 0) => new Date(y, m - 1, d, h, min).getTime();

const sale = (over) => ({
  id: 'abcdefgh1234',
  items: [{ productId: 'p', name: 'Telkomsel 10rb', type: 'digital', price: 12000, cost: 10400, qty: 2, source: 'WeKios' }],
  total: 24000,
  profit: 3200,
  paymentMethod: 'cash',
  paid: 24000,
  change: 0,
  clientCreatedAt: at(2026, 12, 5, 9, 7),
  day: '2026-12-05',
  negativeStock: [],
  voided: false,
  pending: false,
  ...over,
});

test('CSV diawali BOM, pemisah titik koma, baris CRLF', () => {
  const csv = salesCsv([sale()]);
  assert.ok(csv.startsWith('\uFEFFTanggal;Jam;'));
  assert.ok(csv.endsWith('\r\n'));
  assert.equal(lines(csv).length, 2);
});

test('satu baris per barang, dengan total, modal, dan untung', () => {
  const [, r] = lines(salesCsv([sale()]));
  assert.equal(r, '2026-12-05;09:07;abcdefgh;Sah;Telkomsel 10rb;Digital;WeKios;2;12000;10400;24000;20800;0;3200;Tunai;');
});

test('transaksi berisi 2 barang = 2 baris; urut dari yang terlama', () => {
  const two = sale({
    id: 'zzz',
    clientCreatedAt: at(2026, 12, 6),
    items: [
      { productId: 'a', name: 'Casing', type: 'goods', price: 25000, cost: 15000, qty: 1 },
      { productId: 'b', name: 'Servis LCD', type: 'service', price: 50000, qty: 1 },
    ],
  });
  const rows = lines(salesCsv([two, sale()])).slice(1);
  assert.equal(rows.length, 3);
  assert.ok(rows[0].startsWith('2026-12-05'));
  assert.ok(rows[1].includes(';Casing;Barang;'));
});

test('tanpa modal: kolom modal & untung kosong, bukan 0 (supaya tidak dikira untung penuh)', () => {
  const s = sale({ items: [{ productId: 'b', name: 'Servis', type: 'service', price: 50000, qty: 1 }] });
  const r = lines(salesCsv([s]))[1].split(';');
  assert.deepEqual(r.slice(8, 14), ['50000', '', '50000', '', '0', '']);
});

test('transaksi batal tetap ada dengan status Batal; utang & akun memakai label', () => {
  const rows = lines(
    salesCsv([
      sale({ voided: true }),
      sale({ id: 'debt0000', paymentMethod: 'debt', debtor: 'Pak Budi' }),
      sale({ id: 'acc00000', paymentMethod: 'account', accountId: 'x', accountName: 'DANA' }),
    ]),
  ).slice(1);
  assert.ok(rows.some((r) => r.includes(';Batal;')));
  assert.ok(rows.some((r) => r.includes(';"Utang, Pak Budi";') || r.includes(';Utang, Pak Budi;')));
  assert.ok(rows.some((r) => r.includes(';DANA;')));
});

test('sel berisi ; " atau baris baru dikutip dengan benar', () => {
  assert.equal(cell('Kabel; tipe C'), '"Kabel; tipe C"');
  assert.equal(cell('Casing "anti pecah"'), '"Casing ""anti pecah"""');
  assert.equal(cell('baris1\nbaris2'), '"baris1\nbaris2"');
  assert.equal(cell(undefined), '');
  assert.equal(cell(0), '0');
});

test('teks yang bisa dijalankan Excel sebagai rumus dinetralkan', () => {
  assert.equal(cell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(cell('+62812'), "'+62812");
  assert.equal(cell(-5000), '-5000'); // angka negatif tetap angka
});

test('produk: urut nama, stok hanya untuk barang', () => {
  const csv = productsCsv([
    { id: '2', name: 'Telkomsel 10rb', type: 'digital', category: 'Pulsa', provider: 'Telkomsel', price: 12000, cost: 10400, stock: 5, sold: 9 },
    { id: '1', name: 'Casing', type: 'goods', category: 'Aksesoris', price: 25000, stock: 3, unit: 'pcs', active: false },
  ]);
  const [h, a, b] = lines(csv);
  assert.equal(h, 'Nama;Jenis;Kategori;Provider / merek;Sumber modal;Harga jual;Modal;Stok;Satuan;Terjual;Dijual');
  assert.equal(a, 'Casing;Barang;Aksesoris;;;25000;;3;pcs;0;Tidak');
  assert.equal(b, 'Telkomsel 10rb;Digital;Pulsa;Telkomsel;;12000;10400;;;9;Ya');
});

test('CSV memakai tanggal kejadian: jual 25 Des 01.19 (hari lama 24 Des) ditulis 25 Des', () => {
  const [, r] = lines(salesCsv([sale({ clientCreatedAt: at(2026, 12, 25, 1, 19), day: '2026-12-24' })]));
  assert.ok(r.startsWith('2026-12-25;01:19;'), r);
});

test('periode: bulan ini, bulan lalu (melewati pergantian tahun), semua', () => {
  const jan = new Date(2027, 0, 15, 12);
  assert.deepEqual(periodRange('thisMonth', jan), { from: at(2027, 1, 1, 0) });
  // Desember 2026 masih dimulai dengan aturan lama (04.00) dan selesai 31 Des 23.59.
  assert.deepEqual(periodRange('lastMonth', jan), { from: at(2026, 12, 1, 4), to: at(2027, 1, 1, 0) });
  assert.deepEqual(periodRange('thisMonth', new Date(2027, 0, 1, 2)), { from: at(2027, 1, 1, 0) });
  assert.deepEqual(periodRange('all', jan), { from: 0 });
  assert.equal(periodSlug('lastMonth', jan), '2026-12');
  assert.equal(periodSlug('thisMonth', jan), '2027-01');
  assert.equal(periodSlug('all', jan), 'semua');
});

test('diskon mengurangi untung; dibagi ke tiap barang dan jumlahnya pas', () => {
  const s = sale({
    discount: 5000, total: 40000, profit: 13000,
    items: [
      { productId: 'a', name: 'Casing', type: 'goods', price: 20000, cost: 12000, qty: 1 },
      { productId: 'b', name: 'Kabel', type: 'goods', price: 25000, cost: 15000, qty: 1 },
    ],
  });
  const rows = lines(salesCsv([s])).slice(1).map((r) => r.split(';'));
  assert.equal(rows.reduce((a, r) => a + Number(r[12]), 0), 5000);
  assert.equal(rows.reduce((a, r) => a + Number(r[13]), 0), s.profit);
  assert.deepEqual(splitDiscount(1000, [1, 1, 1]).reduce((a, b) => a + b), 1000);
  assert.deepEqual(splitDiscount(0, [5]), [0]);
});
