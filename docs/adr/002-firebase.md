# ADR-002: Firebase (Auth Google + Firestore) sebagai backend

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Keputusan
- Login: Google Sign-In → Firebase Auth.
- Data: Cloud Firestore lewat `@react-native-firebase` (SDK native), BUKAN Firebase JS SDK,
  karena hanya SDK native yang menyimpan cache offline ke disk di React Native.

## Konsekuensi
- SHA-1 dari debug key, upload key, dan Play App Signing key wajib didaftarkan di Firebase,
  atau login gagal dengan `DEVELOPER_ERROR`.
- Biaya dihitung per baca/tulis dokumen → simpan ringkasan harian di `dailySummary`.
- Security Rules wajib membatasi akses per usaha (`businesses/{bizId}`).
