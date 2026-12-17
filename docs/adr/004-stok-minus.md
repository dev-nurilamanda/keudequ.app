# ADR-004: Stok boleh minus, dengan peringatan

- **Status:** Usulan (default sementara — menunggu keputusan pemilik produk)
- **Tanggal:** 2026-12-17

## Konteks
Dua kasir offline menjual barang terakhir yang sama → saat sinkron stok menjadi -1.

## Pilihan
1. Tolak penjualan bila stok lokal habis → pembeli yang sudah membayar ditolak; tetap tidak
   mencegah bentrok antar-perangkat.
2. **Izinkan, tandai `negativeStock`, tampilkan peringatan** → transaksi nyata tidak hilang.

## Keputusan
Pilihan 2. Uang yang sudah diterima adalah fakta dan harus tercatat; stok minus adalah sinyal
untuk stock opname, bukan alasan menolak transaksi.
