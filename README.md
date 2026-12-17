# KeudeQu

Aplikasi pencatatan keuangan & kasir usaha. React Native + Expo + TypeScript,
Firebase (Auth Google + Firestore), offline-first. UI bergaya iOS, full rounded,
"glass flat" tanpa blur.

## Struktur
```
App.tsx                  gerbang: login → buat usaha → MainTabs
src/navigation/          MainTabs: Beranda · Kasir · Produk · Laporan (+ Akun)
src/screens/             layar & lembar (form produk, keranjang, pembayaran, akun)
src/components/          komponen UI (Screen, Sheet, TabBar, ProductRow, SyncBadge, …)
src/lib/                 data & logika (produk, penjualan, keranjang, sinkron, laporan)
src/theme/               warna, radius, tipografi
tests/                   uji unit logika murni (npm test)
firestore.rules          aturan keamanan database
firestore-tests/         uji otomatis aturan keamanan (emulator)
docs/adr/                catatan keputusan arsitektur
.github/workflows/       build Android & uji aturan di GitHub Actions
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
Pasang aturan: **otomatis** oleh workflow *Uji & Pasang Firestore Rules* setiap kali `firestore.rules`
berubah di `main` (setelah uji lolos). Butuh secret `FIREBASE_SERVICE_ACCOUNT`:
Firebase → ⚙️ Project settings → **Service accounts** → **Generate new private key** → salin isi
file JSON ke secret tersebut, lalu hapus file JSON dari perangkat.

Cadangan manual: salin isi `firestore.rules` ke Firebase Console → Firestore → **Rules** → **Publish**.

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
| `FIREBASE_SERVICE_ACCOUNT` | kunci service account (JSON) untuk memasang rules otomatis |
| `GOOGLE_SERVICES_JSON_BASE64` | alternatif: `base64 -w0 google-services.json` |
| `UPLOAD_KEYSTORE_BASE64` | keystore dalam base64 |
| `UPLOAD_KEY_ALIAS` | `keudequ-upload` |
| `UPLOAD_STORE_PASSWORD` / `UPLOAD_KEY_PASSWORD` | password keystore |

## Versi & rilis

| Nama | Contoh | Dari mana | Untuk siapa |
|---|---|---|---|
| **Versi** | `1.0.0` | `app.json` → `expo.version` (diubah manual) | Pengguna, catatan rilis |
| **Build** | `16` | Nomor run workflow *Build Android* (otomatis) | Play Store (`versionCode`, wajib selalu naik) |
| **Kode** | `7e60233` | Commit Git | Developer: kode persis yang dibangun |

Ketiganya tampil di tab **Pengaturan**, mis. `v1.0.0 (build 16) · 7e60233`. **Setiap laporan bug wajib
menyebutkannya.**

Merilis versi baru:
1. Naikkan `version` di `app.json` (perbaikan bug `1.0.0 → 1.0.1`, fitur baru `1.0.0 → 1.1.0`), commit, push.
2. GitHub → **Releases → Draft a new release** → tag `v<versi>` yang **sama persis** (mis. `v1.0.1`).
3. Workflow membuat APK + AAB. Bila tag ≠ `version`, build **sengaja gagal**.

## Merek & halaman login

- Logo asli: `docs/brand/keudequ-icon.svg` (desain Nuril). Ikon aplikasi, ikon adaptif/monokrom, dan splash di
  `assets/` diturunkan dari logo itu.
- Halaman login = desain Nuril (`docs/brand/login-desain-nuril.html`). Animasinya digambar dengan
  **Skia** (`@shopify/react-native-skia`) di thread UI lewat Reanimated: `src/screens/login/scene.ts`
  (terjemahan canvas desain), jalur logo di `src/screens/login/logoPaths.ts`. Teks & tombol komponen native.
  Tanpa WebView, jadi tidak bergantung pada versi WebView di HP pengguna.
