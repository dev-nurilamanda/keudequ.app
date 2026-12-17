# ADR-001: React Native + Expo + TypeScript

- **Status:** Diterima
- **Tanggal:** 2026-12-17

## Konteks
KeudeQu adalah aplikasi kasir & pencatatan keuangan usaha. Dipakai di HP, sering di HP
Android kelas bawah, dengan daftar transaksi yang panjang.

## Pilihan
1. React (web) + Capacitor: satu kode untuk web & HP, tapi UI berjalan di WebView.
2. React Native + Expo: komponen native, scroll/animasi lebih lancar.

## Keputusan
React Native + Expo + TypeScript. Capacitor tidak dipakai.

## Konsekuensi
- (+) Lebih lancar untuk daftar panjang; Android & iOS dari satu kode.
- (−) Versi web tidak menjadi prioritas.
- (−) Butuh development build (bukan Expo Go) karena memakai React Native Firebase.
