# ADR-005: ID usaha pemilik = UID pemilik

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Konteks
Setelah login, aplikasi harus tahu "pengguna ini sudah punya usaha atau belum".
Dengan ID acak, jawabannya butuh query; saat offline dan cache kosong, query mengembalikan
kosong → aplikasi menawarkan "buat usaha" → bisa tercipta usaha ganda.

## Keputusan
Usaha milik seorang pemilik disimpan di `businesses/{uid}`. Cukup membaca satu dokumen
yang ID-nya bisa ditebak, tanpa query. Membuat dua kali = menimpa dokumen yang sama, bukan ganda.

## Konsekuensi
- (+) Aman offline, murah (1 baca), tanpa duplikasi.
- (−) Satu pemilik = satu usaha. Bila nanti butuh banyak cabang, tambahkan koleksi
  terpisah tanpa mengubah usaha pertama.
- Aturan keamanan mengizinkan membaca dokumen usaha yang belum ada (`resource == null`)
  agar pengecekan pertama tidak ditolak; tidak ada data yang bocor karena dokumennya kosong.
