# ADR-006: Pencatatan single entry (bukan double entry)

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Konteks
Double entry (debit = kredit) memberi neraca dan deteksi kesalahan otomatis, tetapi butuh
daftar akun dan lebih rumit bagi pemilik warung.

## Keputusan
KeudeQu memakai single entry: setiap penjualan adalah satu dokumen permanen
(append-only) di `sales`, ditambah stok dan ringkasan harian yang diturunkan darinya.

## Konsekuensi
- (+) Sederhana: laporan penjualan & kas harian.
- (−) Tidak ada neraca; laba rugi terbatas.
- Karena `sales` tetap lengkap dan tidak bisa diubah, jurnal double entry bisa
  dibangkitkan dari data ini kelak tanpa migrasi data.
