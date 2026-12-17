# Backlog KeudeQu

Prioritas: **P1** rusak/salah/wajib · **P2** alur inti · **P3** fitur · **P4** poles tampilan.
Setiap laporan bug menyertakan label build dari tab Akun, mis. `v1.0.0 (build 16) · b638f7c`.

## Syarat sebelum Play Store (P1, semuanya wajib)

> Kebijakan privasi hanya boleh menjanjikan apa yang aplikasi SUDAH lakukan.

- [ ] **Hapus akun & semua data** dari dalam aplikasi (+ halaman web untuk yang sudah uninstall)
  - Given: Nuril login dan punya produk & penjualan
  - When: Akun → Hapus akun → konfirmasi
  - Then: dokumen usaha, produk, penjualan, ringkasan harian terhapus dari server; akun Google
    tidak lagi terhubung; login berikutnya mulai dari "Buat usaha pertamamu"
- [ ] **Unduh salinan data** (ekspor penjualan & produk, mis. CSV)
- [ ] **Kebijakan privasi** (bahasa Indonesia) — ditulis SETELAH dua fitur di atas jadi;
      sebut Google Firebase sebagai penyedia server, kapan pengelola membuka data, hak pengguna (UU PDP)
- [ ] **Formulir Data safety** di Play Console sesuai isi kebijakan privasi
- [ ] **Upload keystore** tetap (secret `UPLOAD_KEYSTORE_BASE64`, cadangan di 2 tempat)
- [ ] **Uji tertutup** sesuai syarat Play Console untuk akun developer pribadi baru

## Temuan review UI build #14 (menunggu laporan Nuril)

- [ ] …

## Ditunda (diputuskan Nuril)

- [ ] P3 Pelunasan utang — uang masuk, BUKAN penjualan baru (pendapatan tidak dihitung dua kali)
