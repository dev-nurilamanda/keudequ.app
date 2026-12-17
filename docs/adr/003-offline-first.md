# ADR-003: Offline-first

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Konteks
Kasir tidak boleh berhenti ketika sinyal hilang. Menurut teorema CAP, saat jaringan putus
kita memilih **ketersediaan** daripada konsistensi.

## Keputusan / aturan kode
1. ID dokumen dibuat di perangkat (`doc(collection(...)).id`).
2. Stok & saldo diubah dengan `increment()`.
3. **Dilarang** `runTransaction()` untuk alur kasir (gagal saat offline).
4. UI tidak menunggu `commit()`; data lokal tersimpan seketika.
5. Simpan `clientCreatedAt` selain `serverTimestamp()` agar urutan tetap benar sebelum sinkron.
