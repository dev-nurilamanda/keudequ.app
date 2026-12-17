# ADR-007: Jenis produk (barang / digital / jasa) dan harga modal

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Konteks
RILCELL (konter HP) menjual barang fisik (aksesoris, HP, rokok), produk digital
(pulsa, kuota, token listrik) dan jasa (servis). Model awal mewajibkan stok untuk semua produk.

## Keputusan
- Produk punya `type`: `goods` (wajib `stock`), `digital` dan `service` (dilarang `stock`/`unit`).
- Produk punya `category` (bawaan konter + bebas) untuk pencarian & filter (50–300 produk).
- `cost` (harga modal) opsional → laba kotor. Baris tanpa modal tidak dihitung, bukan dianggap 0.
- Harga boleh diubah di keranjang (pulsa/servis sering beda harga per transaksi).
- Penjualan menyimpan `paymentMethod` (Tunai/Transfer/QRIS), `paid`, `change`, `profit`;
  `dailySummary` menambah `profit` dan `byMethod`.
- Produk lama tanpa `type` dibaca sebagai `goods`.

## Konsekuensi
- (+) Stok hanya berkurang untuk barang; laporan laba kotor & per metode bayar.
- (−) Laba kotor bergantung pada kedisiplinan mengisi harga modal.
