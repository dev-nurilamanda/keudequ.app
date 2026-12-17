# ADR-008: Batal transaksi, utang, akun pembayaran, dan modal per penjualan

Tanggal: 2026-12-17 · Status: Diterima

## Konteks
Desain UI dari Nuril ("KeudeQu desain UX & UI - Penjualan") menampilkan:
- tabel penjualan hari ini dengan kolom **Modal | Jual | Untung**,
- isian **modal satuan** dan **harga jual satuan** setiap kali menjual,
- cara bayar **Tunai / BSI / Utang** (utang wajib nama yang berutang) dan catatan,
- tombol **Batalkan transaksi** / **Pulihkan transaksi**; yang batal tetap terlihat (dicoret).

Sebelumnya aturan menolak semua perubahan penjualan (`update: false`) dan cara bayar hanya cash/transfer/qris.

## Keputusan
1. **Keranjang tetap dipakai** (banyak produk per transaksi). Dari lembar produk ada tombol
   "Bayar" langsung, jadi penjualan satu produk tetap secepat desain.
2. **Modal diisi per penjualan** (diisi otomatis dari modal produk, boleh diubah). Modal wajib diisi
   (0 boleh) supaya untung tidak "bohong".
3. **Akun pembayaran** disimpan di dokumen usaha: `paymentAccounts: [{ id, name }]`, dikelola pemilik
   di tab Akun (BSI, DANA, GoPay, ShopeePay, …). Belum ada integrasi API — hanya pencatatan.
   Penjualan menyimpan `paymentMethod: 'cash' | 'account' | 'debt'` + `accountId/accountName` atau `debtor`.
   Ringkasan harian memakai kunci `byMethod.cash`, `byMethod.debt`, `byMethod.acc_<id>` — pakai ID
   supaya nama akun boleh diganti.
4. **Batal, bukan hapus.** Satu-satunya perubahan yang diizinkan pada penjualan adalah
   `voided` (+ `voidedAt`, `voidedBy` = pengguna yang login). Pembatalan dikirim dalam satu batch
   bersama pembalikan efeknya: stok kembali (barang), `sold` dikurangi, ringkasan harian dikurangi.
   Pulihkan = kebalikannya. Isi transaksi (item, total, cara bayar) tetap tidak bisa diubah.
5. Produk mendapat field opsional `source` (sumber modal, mis. WeKios/Digipos) dan `sold`
   (jumlah terjual, untuk "Paling sering laku").
6. Pelunasan utang **belum** dibuat (diputuskan Nuril: nanti).

## Akibat
- Jejak tetap utuh: angka yang dibatalkan bisa diaudit, sesuai prinsip buku kas.
- Membatalkan dua kali dari dua HP yang sama-sama offline bisa membalik efek dua kali.
  Untuk satu pengguna risikonya kecil; bila nanti ada banyak kasir, pertimbangkan Cloud Function.
- Produk yang sudah dihapus tidak ikut di-update saat menjual/membatalkan (satu update gagal =
  seluruh batch gagal).
