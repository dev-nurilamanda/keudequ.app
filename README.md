# KeudeQu

Aplikasi pencatatan keuangan & kasir usaha. React Native + Expo + TypeScript,
Firebase (Auth Google + Firestore), offline-first. UI bergaya iOS, full rounded,
"glass flat" tanpa blur.

## Struktur
```
App.tsx                  alur: login → buat usaha → Beranda / Produk
src/screens/             layar: buat usaha, daftar & form produk
src/theme/               warna, radius, tipografi
src/components/          GlassCard, PillButton, TextField, TabBar
src/lib/firebase.ts      login Google → Firebase Auth
src/lib/sales.ts         pencatatan penjualan aman-offline
firestore.rules          aturan keamanan database
firestore-tests/         uji otomatis aturan keamanan
docs/adr/                catatan keputusan arsitektur
.github/workflows/       build Android di GitHub Actions
```

## Setup pertama kali
1. Buat proyek Firebase, tambahkan app Android `com.keudequ.app`.
2. Aktifkan Authentication → Google, dan Cloud Firestore.
3. Unduh `google-services.json` ke root proyek (sudah di-.gitignore).
4. Buat `.env.local`: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web client id>`.
5. `npm install` lalu `npx expo run:android` (butuh development build, bukan Expo Go).

## Keamanan data (Firestore Security Rules)
Aturan ada di `firestore.rules`. Ringkasnya: hanya anggota usaha (`members`) yang bisa
membaca datanya; orang lain yang login dengan akun Google berbeda **tidak bisa melihat apa pun**.
Penjualan tidak bisa diubah/dihapus.

Uji aturan (butuh JDK 25+):
```bash
cd firestore-tests && npm ci && npm test
```
Pasang aturan: salin isi `firestore.rules` ke Firebase Console → Firestore → **Rules** → **Publish**.

## Upload keystore (sekali saja, simpan cadangannya di 2 tempat!)
```bash
keytool -genkeypair -v -storetype PKCS12 -keystore keudequ-upload.keystore \
  -alias keudequ-upload -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore keudequ-upload.keystore   # salin SHA-1 → Firebase
base64 -w0 keudequ-upload.keystore                   # → secret UPLOAD_KEYSTORE_BASE64
```

## GitHub Secrets
| Secret | Isi |
|---|---|
| `GOOGLE_SERVICES_JSON` | isi file `google-services.json` apa adanya (salin–tempel) |
| `GOOGLE_SERVICES_JSON_BASE64` | alternatif: `base64 -w0 google-services.json` |
| `UPLOAD_KEYSTORE_BASE64` | keystore dalam base64 |
| `UPLOAD_KEY_ALIAS` | `keudequ-upload` |
| `UPLOAD_STORE_PASSWORD` / `UPLOAD_KEY_PASSWORD` | password keystore |
