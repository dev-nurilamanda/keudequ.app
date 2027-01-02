# Backlog KeudeQu

Prioritas: **P1** rusak/salah/wajib · **P2** alur inti · **P3** fitur · **P4** poles tampilan.
Setiap laporan bug menyertakan label build dari tab Pengaturan, mis. `v1.0.0 (build 16) · b638f7c`.

## Prinsip tetap: anggaran ketukan alur penjualan (keputusan Nuril, 21 Des)

> Pelajaran dari Private POS: alur berbelit lahir dari "satu ketukan lagi masih aman" yang diulang terus.

Mencatat **satu penjualan tunai** dihitung dari tab Penjualan sampai tersimpan (mengetik pencarian tidak dihitung).

- **Target 3 ketukan · batas toleransi 4 · 5 atau lebih DITOLAK.**
- Kondisi 21 Des (`5e72376`): **4 ketukan**: Catat penjualan → ketuk produk → Bayar → Simpan.
- Setiap usulan fitur (dari Nuril, Claude, atau Copilot) yang menyentuh alur penjualan wajib menyebut
  jumlah ketukan sebelum dan sesudah. Fitur yang menambah ketukan baru boleh masuk hanya jika ada
  ketukan lain yang dihapus.

## Syarat sebelum Play Store (P1, semuanya wajib)

> Kebijakan privasi hanya boleh menjanjikan apa yang aplikasi SUDAH lakukan.

- [ ] **Hapus akun & semua data** dari dalam aplikasi (+ halaman web untuk yang sudah uninstall)
  - Given: Nuril login dan punya produk & penjualan
  - When: Akun → Hapus akun → konfirmasi
  - Then: dokumen usaha, produk, penjualan, ringkasan harian terhapus dari server; akun Google
    tidak lagi terhubung; login berikutnya mulai dari "Buat usaha pertamamu"
- [ ] **Unduh salinan data** (ekspor penjualan & produk, mis. CSV) — dibuat, **menunggu uji Nuril**
  - Pengaturan → Data → Ekspor data; penjualan per periode (Bulan ini / Bulan lalu / Semua) + produk
  - CSV pemisah `;` + BOM (Excel bahasa Indonesia), satu baris per barang, transaksi batal berstatus "Batal"
  - Given: ada penjualan bulan ini / When: Ekspor penjualan → bagikan ke Drive/WhatsApp →
    Then: file terbuka rapi per kolom di Excel/Sheets dan jumlah kolom Untung (Status = Sah) = laporan bulan ini
- [ ] **Kebijakan privasi** (bahasa Indonesia) — ditulis SETELAH dua fitur di atas jadi;
      sebut Google Firebase sebagai penyedia server, kapan pengelola membuka data, hak pengguna (UU PDP)
- [ ] Tautan **Kebijakan privasi** yang mudah ditemukan: di Pengaturan, dan kecil di halaman login
      (keterangan "data disimpan di Google Firebase" dihapus dari login atas permintaan Nuril — pindah ke sini)
- [ ] **Formulir Data safety** di Play Console sesuai isi kebijakan privasi
- [ ] **Upload keystore** tetap (secret `UPLOAD_KEYSTORE_BASE64`, cadangan di 2 tempat)
- [ ] **Uji tertutup** sesuai syarat Play Console untuk akun developer pribadi baru

## Temuan review UI build #14 (laporan Nuril, 18 Des)

- [x] P1 Halaman login menampilkan "Untung hari ini Rp0" padahal belum login → login didesain ulang tanpa angka
- [x] P4 Nama produk di tabel Penjualan turun baris (kolom sempit) → nama lebar penuh, angka di baris kedua
- [x] P4 "Sumber modal (boleh kosong)" terkesan tidak berguna → teks diganti dengan penjelasan manfaat
- [x] P2 Tab Akun → **Pengaturan**; nama usaha & akun pembayaran dibuka di sub-halaman
- [x] P4 Logo & halaman login dari desain Nuril (animasi asli di WebView, ikon adaptif + monokrom, splash)
- [x] P2 Animasi login patah-patah, jeda logo diam di splash, ikon kurang terlihat (review video, build #18)
      → animasi pindah dari WebView ke **Skia** di thread UI (keputusan Nuril, pilihan C; APK 13 → 19 MB);
      splash ditutup saat layar siap; ikon berlatar gelap. **Lolos uji Nuril di build #21**: tanpa jeda,
      mulus, teks muncul berurutan, ketuk = lewati, ketuk logo = putar ulang, login berulang berhasil.
- [ ] P2 Halaman Produk & form dari desain Nuril — dibuat, **menunggu uji Nuril**
  - Daftar: tabel Nama/Modal/Jual/Untung per kategori, chip kategori, cari nama/provider, "N dijual",
    produk nonaktif di "Tidak dijual" (redup) & tidak muncul di kasir
  - Form: dropdown Jenis/Kategori/Provider/Sumber modal (+ isian baru), kartu Untung/Rugi,
    "Simpan meski rugi", sakelar "Masih dijual", tombol Hapus kecil
  - Keputusan Nuril: Jenis tetap ada & stok hanya untuk Barang; Provider hanya muncul untuk kategori
    pulsa & data (kata kunci pulsa/data/kuota/paket/perdana/voucher, atau bila sudah terisi); sakelar + Hapus
  - Keadaan kosong: gambar kartu daftar kosong + tombol tambah (bukan gambar toko)

## Investigasi: angka tidak sinkron (ekspor Nuril, 18 Des)

Penjualan `wQaBYN2Z` (17 Des 23.57 WIB = 16.57 UTC) ada di file ekspor, tapi tidak dihitung di
"Terjual" produk maupun di Laporan 30 hari (Rp24.000 vs seharusnya Rp36.000).

- [x] "Terjual" kurang 1 → **penjelasan terbukti**: penjualan itu dicatat build ≤ #13; penghitung `sold`
      baru ada sejak build #14 (17.32 UTC). Dua penjualan sesudahnya terhitung benar (Terjual = 2).
- [x] Laporan 30 hari tidak memuat 17 Des — **lolos build #26**: 17 Des Rp12.000, total Rp36.000, untung 5.100
      (cocok dengan ekspor).
- Riwayat diagnosis: Laporan 30 hari tidak memuat 17 Des, padahal build #13 juga menulis ringkasan harian.
      Dugaan A: pembacaan riwayat gagal & disembunyikan kode (`() => setRows([])`) — **diperbaiki:
      error kini tampil di Laporan, total tidak ditampilkan bila riwayat gagal dimuat**.
      Dugaan B: dokumen ringkasan 17 Des memang tidak ada.
      **Build #25 membuktikan A**: `failed-precondition: The query requires an index` — kueri
      `orderBy(documentId(), 'desc')` butuh indeks komposit. Riwayat TIDAK PERNAH termuat sejak awal.
      Perbaikan: rentang `documentId() >= hari pertama jendela` + urutan naik (indeks bawaan), dibalik
      di HP. Sekalian benar secara makna: "30 hari" = 30 hari kalender, bukan 30 dokumen terakhir.
      Uji: Laporan 30 hari menampilkan 17 Des; total Rp36.000, untung sama dengan jumlah kolom Untung
      (Status Sah) di ekspor penjualan.
- [x] `useTodaySales` juga menelan error → diganti `useDaySales` yang mengembalikan `error` (tampil merah).
- [ ] Pertimbangkan alat "Hitung ulang dari transaksi" (pemilik): bangun ulang Terjual & ringkasan
      harian dari catatan penjualan, untuk data lama yang dicatat versi sebelumnya.

## Temuan Laporan build #27 (Nuril, 18 Des)
- [ ] "30 hari terakhir" membingungkan: Total Rp36.000 tapi baris yang terlihat hanya 17 Des Rp12.000
      (hari ini tidak ikut jadi baris), dan rentang tanggalnya tidak disebut.
      Perbaikan: baris "Hari ini, Jum 18 Des" ikut tampil; judul menyebut rentang. Koreksi Nuril: jangan sebut
      tanggal sebelum ada data ("19 Nov" padahal mulai mencatat 17 Des) → judul "Sejak mulai mencatat ·
      17 Des – 18 Des" selama data < 30 hari, baru "30 hari terakhir · 19 Nov – 18 Des" bila sudah penuh.
      Given 3 penjualan (17 & 18 Des), Then baris Hari ini Rp24.000 + 17 Des Rp12.000 = Total Rp36.000.

## Temuan build #30: transaksi hari sebelumnya tidak bisa dilihat (Nuril, 18 Des) — P1
Tab Penjualan hanya memuat hari ini; Laporan menghitung "17 Des · 1 transaksi" tanpa jalan membukanya,
dan transaksi salah dari hari lalu tidak bisa dibatalkan. Cacat desain (angka tak bisa ditelusuri).
- [x] **Lolos build #31** (screenshot Nuril 19.43): 17 Des dibuka dari Laporan, dibatalkan → baris dicoret
      "dibatalkan", Laporan Total Rp36.000 → Rp24.000, untung 5.100 → 3.400.
- [ ] Disetujui Nuril + tambahan "beri tahu juga yang dibatalkan" → dibuat (build #32): ringkasan harian kini
      menyimpan `voided` (rules + uji 61 lolos). Penjualan & Laporan: "0 transaksi · 1 dibatalkan"; hari tanpa
      transaksi sah: angka abu-abu. Data lama (batal sebelum #32) tidak punya penghitung → Pulihkan lalu Batalkan lagi.
      Usulan awal: kepala tabel "0 transaksi" padahal 1 baris (batal) terlihat →
      "0 transaksi · 1 dibatalkan"; Laporan "untung 0" hijau → abu-abu (ringkasan harian tidak menyimpan jumlah batal, jadi "0 transaksi" tetap).
- Perbaikan: Penjualan `‹ Jumat, 18 Des ›` (› mati di hari ini, "Kembali ke hari ini"); baris hari di
      Laporan bisa diketuk → Penjualan hari itu; detail transaksi menyebut tanggal + jam.
      Given data uji (17 Des 1 trx, 18 Des 2 trx):
      When Laporan → ketuk "Kam, 17 Des", Then Penjualan Kam, 17 Des: 1 trx Pulsa Telkomsel 10.000, untung 1.700.
      When ‹ dari hari ini, Then sama; When ›, Then kembali ke hari ini (2 trx, Rp24.000).
      When transaksi 17 Des dibatalkan, Then Laporan Total Rp24.000; Pulihkan → Rp36.000.

## Redesain daftar transaksi Penjualan (spesifikasi Nuril, 18 Des) — build #33
Panel putih radius 36 (FlatList bergulir sendiri), judul "Transaksi" + "Jumat, 18 Des · N" (N = tidak batal),
garis saat digulir; tiap transaksi = baris jam | cara bayar + kartu #F1F3F4 (nama, Modal/Jual/Untung).
Keputusan Nuril: tab bar putih/pil abu hanya di Penjualan; ‹ › tetap di kepala + ketuk tanggal = kalender;
"belum terkirim" di keterangan kanan; kosong hari lalu = "Tidak ada penjualan pada Kam, 17 Des".
Uji Android:
- [~] 0 & 1 transaksi lolos (video Nuril build #33: 16 Des kosong, 17 Des 1 batal); 4 transaksi digulir, ringkasan
      utuh. 30 transaksi belum diuji.
- [ ] Kartu terakhir tidak tertutup tombol (belum terlihat sampai ujung daftar di video).
- [ ] "Paket Data Telkomsel Combo Sakti 30 GB 28 Hari" turun ke baris 2 tanpa menggeser angka.
- [ ] 1.250.000 dengan font HP terbesar: nominal mengecil, tidak terpotong/turun baris.
- [~] Batal lolos (17 Des). Utang & Rugi belum diuji.
- [x] Kalender lolos: 15/16/17 Des dipilih, 19 Des ke atas abu-abu.
- [ ] Kecil: saat memuat, judul panel sempat "Jumat, 18 Des · 0" & kartu Rp0 (frame pertama video) → tampilkan "…".
- [x] KEPUTUSAN Nuril: hari tanpa transaksi sah → "Rp0" di kartu hitam ABU-ABU (build #34; Laporan ikut).

## Desain Produk "pill" — DIKERJAKAN build #34 (pill harga hitam sesuai draf)
Masalah: nama produk panjang terpotong ("Paket data Telkomsel 7GB …") karena berbagi baris dengan 3 kolom angka.
Draf: `docs/design/produk-pill/produk-pill-atas.png`, `produk-pill-bawah.png`.
- Informasi dikurangi: nama + harga jual saja (modal/untung di form Ubah produk).
- Kartu: baris atas = nama selebar kartu, tanpa batas baris. Baris bawah: kiri pill sumber modal (abu #F1F3F4,
  teks #56616B) + pill stok untuk barang ("Stok habis" #FDECEA/#9B1C1C); kanan bawah pill harga jual hitam
  #101418, angka putih 15/700. Jual < modal → pill merah "Rugi 500" di kiri pill harga.
- Judul kolom "Nama | Modal | Jual | Untung" dihapus.
- Terbuka: pill harga hitam (draf) atau abu-abu; sekalian rapikan spasi ganda di nama produk saat disimpan.

## Desain form Tambah/Ubah produk — DIKERJAKAN build #34 (PickerMenu & placement.ts dihapus)
Masalah: dropdown melayang sempit (64% lebar, maks 5 baris, menutupi form, input "baru" berdesakan).
Draf: `docs/design/form-produk/1-form.png`, `2-kategori.png`, `3-sumber.png`.
- Jenis: bukan dropdown → tombol pilih langsung Barang | Digital | Jasa (ikon cube/flash/construct),
  aktif hitam, wadah #F1F3F4, di dalam kartu di bawah label "Jenis".
- Kategori & Sumber modal: baris tetap (nilai + chevron), ketuk → lembar dari bawah (BottomSheet yang ada:
  latar #F1F3F4, radius atas 36, judul "Pilih kategori"/"Pilih sumber modal", tombol ✕, area gelap menutup).
  Isi: kartu putih berisi pill (wrap) semua pilihan, terpilih hitam + ✓; di bawahnya input "Kategori baru"/
  "Sumber baru" + tombol + hitam; keterangan kecil. Pilihan baru langsung terpilih. Lembar naik bersama keyboard.
- Baris Satuan, pesan untung/rugi, Masih dijual, Hapus tetap seperti sekarang (tidak digambar di draf).
- Menggantikan PickerMenu/placement.ts (bisa dihapus bila tidak dipakai lagi).

## Temuan video Nuril build #35: form produk & keyboard — diperbaiki build #36
- [ ] Given form Ubah produk, When ketuk Nama (keyboard naik), Then tombol "Simpan perubahan" menempel di atas
      keyboard TANPA celah kosong (sebelumnya ada jarak ±inset navigasi + 16). Sama untuk lembar Dompet.
- [ ] Given keyboard terbuka, When ketuk Kategori/Provider/Sumber modal, Then keyboard turun dulu, lembar pilih
      langsung tampil penuh (sebelumnya sempat sempit/terpotong lalu melompat).

## Temuan Nuril di Dompet (screenshot 19 Des) — diperbaiki build berikutnya
- [ ] Given Laci tunai saldo awal belum diisi, When isi Rp900.000.000 lalu Simpan, Then tersimpan
      (dulu: `permission-denied`, juga di build #37). **Penyebab terbukti:** `increment()` di
      @react-native-firebase Android selalu `FieldValue.increment(double)`, jadi saldo jadi desimal
      (900000000.0) dan rules `balance is int` menolak. Dugaan pertama (dua update satu batch) salah.
      Rules kini `wholeNumber` (angka bulat, boleh tersimpan desimal). Uji emulator mereproduksi bug di
      rules lama. **Dampak:** sejak build #35 setiap penjualan yang menyentuh dompet ikut ditolak
      server ("Server menolak penjualan") — cek ulang penjualan sejak 18 Des.
- [ ] Given kolom uang, When mengetik 100.000.000, Then semua digit terlihat (kotak melebar, dulu "L.000.000").
- [ ] Given form dompet, Then label "Peringatan saldo tipis" + penjelasan; "Bisa untuk bayar pelanggan"
      menjelaskan cara mematikannya.
- [ ] Given dompet Dana (E-wallet, dibuat sebelum build ini), When buka Sumber modal produk, Then Dana
      TIDAK muncul. When nyalakan "Bisa jadi sumber modal" di Dana, Then Dana muncul, dan menjual produk
      bersumber Dana memotong saldo Dana sebesar modal. Dompet lama: hanya jenis Server otomatis sumber modal.

## Video 42104 & 42105: kedip saat buka aplikasi dan saat ketuk ⓘ (Nuril, 20 Des)
Buka aplikasi (sudah login): dulu splash hitam tanpa logo (`splash-icon.png` transparan) → "Memuat data
usaha…" terang (splash ditutup sebelum data usaha siap) → Penjualan = tiga pergantian. ⓘ memakai Modal
kedua → Android merebut fokus → keyboard turun, lembar turun-naik.
- [ ] Given sudah login, When buka aplikasi berulang kali, Then latar gelap → logo KeudeQu DIBANGUN seperti
      di halaman masuk (garis Q, tenda jatuh, mint mengisi, ±1,5 dtk) → ditahan sebentar → memudar membuka
      Penjualan; tidak ada "Memuat data usaha…" atau kilatan abu-abu. (Build #42 hanya logo diam ±0,3 dtk —
      Nuril: "jelek banget gada animasi logonya", video 42114.)
- [ ] Given lembar Tambah dompet dengan keyboard terbuka, When ketuk ⓘ, Then kartu info muncul di atas,
      keyboard TETAP terbuka, lembar tidak bergerak; ketuk di luar → kartu hilang. Sama di Pindah saldo
      & form produk.

## Bahasa aplikasi: hapus kalimat keterangan, penjelasan penting ke ⓘ (Nuril, 19 Des)
Aturan: label cukup menyebut apa. Penjelasan konsep uang/akibat pilihan → `InfoTip` (ⓘ, ketuk → kartu kecil).
Data singkat (mis. "Stok 12") tetap tampil lewat `FormRow sub`. "Boleh kosong", "ketuk untuk…", catatan di
bawah lembar dihapus.
- [ ] Given form dompet, Then label: Saldo awal ⓘ, Batas saldo tipis ⓘ, Terima pembayaran ⓘ, Sumber modal ⓘ,
      Aktif ⓘ; tanpa kalimat abu-abu di bawahnya. Ketuk ⓘ → kartu penjelasan, ketuk di mana saja → tutup.
- [ ] Given Dompet, Then hero "Total uang" tanpa "Laci tunai + rekening + saldo server"; tanpa "ketuk untuk
      lihat mutasi". Pembayaran: tanpa "ketuk untuk ubah", tanpa "Boleh kosong". Form produk: Jenis ⓘ, Modal ⓘ,
      Masih dijual ⓘ. Laporan: Total ⓘ. Ekspor: Penjualan ⓘ.

## Video 42090: animasi pindah tab + angka Laporan melompat (Nuril, 19 Des)
- [ ] Given tab Penjualan, When ketuk Dompet, Then layar Dompet memudar masuk sambil bergeser sedikit dari
      kanan (±220 ms); ketuk tab di kiri → masuk dari kiri. "Kurangi animasi" di HP aktif → tanpa gerak.
- [ ] Given riwayat 17–19 Des Rp110.000, When buka Laporan berulang kali, Then Total tidak pernah sempat
      tampil "19 Des · Rp12.000" (cache lokal Firestore belum lengkap). Selama memuat: "Riwayat penjualan · —".
- Koreksi: laporan build #39 menyebut sha 9b3c2a7 — salah, yang benar 4035d3f (sha kini diambil dari git).

## Temuan video 42040: buka dompet terasa "glitch" (Nuril, 19 Des)
Frame 24 fps: ±80 ms pertama mutasi belum dimuat → tombol Pindah saldo menempel di bawah kartu hitam,
lalu melompat turun saat mutasi muncul.
- [ ] Given daftar Dompet, When ketuk Laci tunai, Then tombol Pindah saldo sudah di bawah layar sejak
      frame pertama dan tidak bergeser (dipaku di luar daftar gulir).
- [ ] Given Laci tunai pernah dibuka, When kembali lalu buka lagi, Then mutasi langsung tampil tanpa
      putaran memuat (disimpan sementara per dompet, tetap diperbarui live).

## Aturan hapus / nonaktif / ganti nama dompet (disetujui Nuril, 19 Des)
Prinsip: catatan tidak pernah dihapus, hanya dipindah/ditutup. Buku harus sama dengan uang nyata.
- [ ] Given dompet baru "Dnaa" saldo 0 tanpa mutasi, When Ubah → Hapus dompet → Hapus, Then dompet hilang
      (dicek ke server; tanpa sinyal: "Tidak ada sinyal").
- [ ] Given Dana pernah punya mutasi (saldo awal/penjualan), When Hapus, Then ditolak: "sudah punya
      mutasi … Nonaktifkan saja". Given saldo ≠ 0, Then "Pindahkan saldonya dulu".
- [ ] Given Dana Rp512.000, When matikan Aktif, Then muncul "Saldo Rp512.000 pindahkan ke" (wajib pilih).
      Pilih Laci tunai → Simpan, Then Laci +512.000, Dana Rp0 & pindah ke "Tidak aktif", Total tetap,
      mutasi "pindah saldo" di keduanya. Saldo minus ditutup dari dompet tujuan.
- [ ] Given produk bersumber modal "Digipoos", When dompet Digipoos diganti nama "Digipos", Then sumber
      modal produk itu ikut jadi "Digipos" (pencocokan tanpa beda huruf besar/kecil).
- Laci tunai tidak bisa dihapus (rules + aplikasi).

## Masukan Nuril 20 Des (screenshot 42144–42150): awan, ⓘ, label, dropdown dompet
- Awan "Tersimpan" di kepala Penjualan/Dompet/Laporan: hanya tampil bila ADA MASALAH (offline / belum terkirim);
  status lengkap tetap di Pengaturan → Data. (SyncBadge `quiet`.)
- Form Tambah/Ubah dompet: ⓘ dari 5 jadi 1 (hanya "Sumber modal" — satu-satunya yang salah pilih = saldo terpotong).
  Pindah saldo: ⓘ "Biaya admin" dihapus. Aturan: ⓘ hanya untuk konsep yang kalau salah paham merusak data.
- "Catat penjualan" → "Catat transaksi"; judul "Pilih produk" → "Catat transaksi"; cari → "Cari produk".
  Tab "Penjualan" tetap (admin transfer = penjualan jasa).
- Pilihan dompet = DROPDOWN (WalletSelect: baris "Label · nama, saldo ⇕", daftar terbuka di bawahnya), dipakai di
  Transfer, Pindah saldo (Dari/Ke), dan "Sisa saldo ke" saat menonaktifkan. Deretan pil dompet dihapus.
- Uang pemilik (tambah modal/prive): DISETUJUI & DIKERJAKAN 20 Des — lihat 4c.
- [ ] Given semua tersimpan, Then tidak ada awan di kepala 3 halaman; matikan data → muncul awan "Offline".
- [ ] Given Transfer, When ketuk "Transfer dari", Then daftar dompet + saldo terbuka di bawah; pilih → tertutup.

## Permintaan Nuril 20 Des: serasikan penulisan nama bank & e-wallet di seluruh aplikasi
- Satu sumber nama resmi: `src/lib/platforms.ts` (PLATFORMS). `findPlatform()` mengenali tulisan yang jelas sama
  ("Dana", "bsi", "Bank Syariah Indonesia") — ketat: "BSI Kantor" bukan BSI.
- Nama dompet Bank/E-wallet = DROPDOWN dari daftar resmi (bisa dicari); "Pakai …" hanya bila tidak ada di daftar.
  Tunai & Server tetap diketik (Digipos, WeKios).
- Dompet lama dirapikan otomatis sekali (pemilik): "Dana" → "DANA", "Bank Syariah Indonesia" →
  "Bank Syariah Indonesia (BSI)". Jurnal & transaksi lama TIDAK diubah (jejak), hanya TAMPIL dengan nama resmi.
- Sumber modal produk lama tetap cocok dengan dompet yang dirapikan (kunci platform); pilihan tidak dobel.
- Nama dobel dicegah: "bsi" ditolak bila "Bank Syariah Indonesia (BSI)" sudah ada.
- [ ] Given dompet "Dana" & "Bank Syariah Indonesia", When buka build baru (pemilik), Then tampil "DANA" &
      "Bank Syariah Indonesia (BSI)"; transaksi lama di Penjualan juga tampil "DANA".
- [ ] Given Tambah dompet → Jenis Bank, When ketuk Nama → ketik "rakyat", Then "Bank Rakyat Indonesia (BRI)".
- [ ] Given Jenis E-wallet, Then daftar hanya DANA, GoPay, OVO, ShopeePay, LinkAja.

## Temuan Nuril (video 42184, 20 Des): angka berkedip saat mengetik — semua kotak uang
- Bukti frame penuh: frame 1039 kotak menampilkan "5088" mentah lalu frame 1040 "5.088"; frame 1047 "50.8888"
  lalu "508.888". Penyebab: isi TextInput = teks bertitik → Android menulis ketikan dulu, JS menimpa 1 frame kemudian.
- Perbaikan (MoneyInput, dipakai SEMUA kotak uang): TextInput menyimpan angka mentah persis seperti diketik
  (teks transparan, kursor & sorotan asli disembunyikan); angka bertitik + kursor digambar di atasnya.
  Tes `tests/money.test.mjs` gagal dengan perilaku lama (berhenti di ketikan "8", sama dengan video), lolos sekarang.
- [ ] Given Uang pemilik → Jumlah, When ketik 508888 cepat, Then tidak pernah tampil angka tanpa titik / digit dobel.
- [ ] Given kotak berisi 500.000, When disentuh, Then angka tersorot hijau; ketik 5 → menjadi 5 (angka lama terganti).
- [ ] Given Transfer Nominal/Admin/Biaya bank, Pembayaran "Uang diterima", Saldo awal, Tarif, Diskon: sama mulusnya.

## Masukan Nuril 20 Des (draf 42172–42173): akun Uang pemilik, Pembayaran baru, Diskon
- Prive BUKAN beban dan BUKAN dompet: akun `drawing` (lawan modal). Nuril butuh angkanya terlihat → akun
  "Uang pemilik" di Dompet (bagian "Pemilik", hanya pemilik): baris "Diambil bulan ini Rp…" → halaman sendiri
  dengan kartu hitam (prive bulan ini, modal masuk, prive sejak awal tahun), geser bulan ‹ ›, rincian per hari.
  Saldo awal ikut dihitung "Modal masuk" (sama-sama uang pemilik masuk usaha).
- Tombol Pindah saldo + Uang pemilik dipaku di bawah halaman Dompet (seperti rincian dompet).
- Pembayaran: pil per akun (nama terpotong "Bank Syaria…") diganti **Tunai | Non-tunai | Utang**; Non-tunai →
  dropdown "Masuk ke" (nama utuh + saldo). Lalu Catatan, Diskon, dan Untung kecil (tidak dominan).
- Diskon: daftar siap pakai di Pengaturan → Diskon (pemilik; bawaan Rp1.000, Rp2.000), kasir hanya memilih.
  Transfer/Tarik tunai juga punya "Bebas admin". Diskon ≤ harga.
  Jurnal: Dompet (D) bayar bersih · Diskon (D) · Pendapatan (K) harga penuh. Penjualan `total` = yang dibayar
  (bersih), `discount` disimpan; ringkasan harian + `discount` (rules diubah, tes emulator). Batal membalik semuanya.
  Sumber modal maks 2 bila ada diskon (batas 6 baris jurnal).
- [ ] Given Pengaturan → Diskon, When tambah 3.000 → Simpan, Then pilihan: Tanpa diskon, Rp1.000, Rp2.000, Rp3.000.
- [ ] Given keranjang Pulsa 12.000 (modal 10.300), When Diskon Rp1.000, Then "Harga 12.000 − diskon 1.000 = bayar
      11.000", tombol "Simpan Rp11.000", Untung Rp700; detail transaksi: Harga jual 12.000, Diskon −1.000, Dibayar 11.000.
- [ ] Given Non-tunai, When ketuk "Masuk ke", Then daftar akun nama lengkap + saldo; tanpa pilihan → "Pilih akun…".
- [ ] Given Transfer 500.000 admin 5.000 ditambah, biaya 2.500, When Diskon "Bebas admin", Then bayar tunai 500.000,
      Untung −2.500 (Rugi); batalkan → Laci & dompet kembali.
- [ ] Given Ambil pribadi 500.000 hari ini, Then Dompet → Pemilik "Uang pemilik · Diambil bulan ini Rp500.000"
      (merah); ketuk → kartu hitam Rp500.000, ‹ November → Rp0, › mati di bulan ini.
- [ ] Given login kasir, Then bagian Pemilik dan tombol bawah tidak tampil.

## Temuan Nuril (screenshot 42138–42139, 20 Des): saldo awal tidak bisa diisi setelah dompet dibuat kosong — P1
Sebab: `addWallet` selalu menulis `opened: true`, walau saldo awal dikosongkan → kartu "Isi saldo awal" (syarat
`!opened`) tidak pernah muncul; satu-satunya jalan = Pindah saldo (salah: itu memindah uang dompet lain, bukan modal).
Perbaikan: aturan murni `canSetOpening` — muncul bila belum diisi ATAU dompet belum punya mutasi sama sekali.
- [ ] Given dompet "Bank Syariah Indonesia" saldo 0 tanpa mutasi, When dibuka, Then kartu "Isi saldo awal" tampil;
      isi 1.000.000 → saldo Rp1.000.000, mutasi "Saldo awal", kartu hilang.
- [ ] Given dompet yang sudah punya mutasi, Then kartu tidak tampil. Kasir tidak pernah melihat kartu ini.

## Uji Android Transfer & Tarik tunai (build berikutnya, 20 Des)
Hasil uji Nuril build #45 (screenshot 42135–42137): admin otomatis, untung, batal/pulihkan JALAN; saldo Laci & Dana
cocok dengan hitungan. Temuan dari screenshot: dompet bernama "Bank Syariah Indonesia" tidak dikenali sama dengan
BSI → BSI→BSI akan kena 2.500. Tes merah dulu, lalu diperbaiki (nama lengkap tanpa "(BSI)" ikut dicocokkan).
Cara simpan: penjualan JASA (`sale.trx`), total = admin, profit = admin − biaya bank, satu item `trx_<jenis>`;
jurnal kind `sale` + meta `{trx, to|from}`: Laci ± · dompet ± · revenue −admin · cogs +biaya. Tanpa ubah rules
(tes rules baru: kasir mencatat transfer satu batch). Biaya bank = HPP jasa (bukan `fee`), jadi tidak dobel di Laporan.
- [ ] Given Pilih produk, When ketuk "Transfer", Then halaman penuh "Transfer & tarik tunai", tab Transfer aktif,
      dompet terakhir (atau pertama) terpilih. Tombol Transfer/Tarik tunai hilang saat mengetik di pencarian.
- [ ] Given nominal 500.000, tujuan BCA, dompet BSI, When dilihat, Then admin 5.000, biaya bank 2.500,
      ringkasan Laci +505.000 · BSI −502.500, Untung Rp2.500.
- [ ] Given nominal 15.000, tujuan DANA, dompet Dana, Then admin 3.000, biaya 0, untung 3.000;
      saldo Dana 10.000 → teks merah "Saldo Dana tidak cukup · sisa Rp10.000", Simpan tetap bisa.
- [ ] Given nominal 1.000.000 → admin 10.000; ubah admin manual ke 7.000 lalu ubah nominal → admin tetap 7.000.
- [ ] Given Dipotong, nominal 500.000, admin 5.000, Then "Bayar tunai 500.000 · kamu kirim 495.000".
- [ ] Given Tarik tunai 300.000 dari GoPay ke BSI, Then BSI +305.000, Laci −300.000, untung 5.000.
- [ ] Given lembar "Pilih tujuan", When ketik "rakyat", Then muncul Bank Rakyat Indonesia (BRI);
      ketik nama yang tidak ada → baris "Pakai “…”". Keyboard tidak tertutup / tidak berkedip.
- [ ] When Simpan, Then kembali ke Penjualan, toast "Transfer 500.000 ke BCA tercatat · untung Rp2.500";
      kartu: kanan atas "BSI", kolom Biaya 2.500 · Admin 5.000 · Untung 2.500; kartu hitam untung +2.500.
- [ ] Given tab Dompet → BSI, Then mutasi "Transfer ke BCA" −502.500; Laci tunai "Transfer ke BCA" +505.000.
- [ ] Given detail transaksi → Batalkan, Then saldo BSI & Laci kembali, mutasi "Transaksi dibatalkan", untung hari itu turun.
- [ ] Given transfer BSI → GoPay biaya diisi 1.000 lalu disimpan, When transfer BSI → GoPay lagi, Then biaya terisi 1.000.
- [ ] Given Pengaturan (pemilik) → "Tarif admin transfer", When ubah admin nominal biasa ke 6.000, Then transfer
      berikutnya < 1 juta terisi 6.000. Kasir tidak melihat baris ini.
- [ ] Kotak uang menerima 10 digit: 9.999.999.999 tampil utuh, digit ke-11 diabaikan.

## Uji Android build #35 — Dompet (tab ke-5)
Model: `wallets/{id}` (saldo = ringkasan jurnal) + `journal/{waktu_acak}` double entry, server menolak jurnal
tidak seimbang & melarang ubah/hapus jurnal. Akun pembayaran lama → dompet ber-ID sama (Pengaturan → Akun
pembayaran dihapus; cara bayar saat menjual = dompet "Bisa untuk bayar pelanggan"). Penjualan sebelum Dompet
tidak dijurnal (dibatalkan pun tidak mengubah saldo).
- [ ] Buka tab Dompet pertama kali (pemilik): muncul "Laci tunai" + BSI, keterangan "Saldo awal belum diisi".
- [ ] Ketuk Laci tunai → Isi saldo awal 100.000 → saldo 100.000, mutasi "Saldo awal +100.000", total naik.
- [ ] Tambah dompet "Digipos", jenis Server, saldo awal 200.000, ingatkan di bawah 250.000 → "Saldo menipis" merah.
- [ ] Given produk sumber modal "Digipos" modal 10.300 jual 12.000, When dijual tunai, Then Laci +12.000,
      Digipos −10.300, total dompet naik 1.700 (= untung). Mutasi Laci: "Penjualan +12.000".
- [ ] When transaksi itu dibatalkan, Then Laci −12.000 & Digipos +10.300 ("Penjualan dibatalkan"); dipulihkan → kembali.
- [ ] Pindah saldo Laci → BSI 50.000 → Laci −50.000, BSI +50.000, total tetap. Biaya admin 2.500 → asal −52.500.
- [ ] Pindah melebihi saldo / ke dompet yang sama → ditolak dengan pesan.
- [ ] Ubah dompet: ganti nama, matikan "Bisa untuk bayar" → hilang dari pilihan bayar saat menjual; nonaktif → pindah
      ke "Tidak aktif". Laci tunai tidak bisa diganti jenis/dinonaktifkan.
- [ ] Sumber modal di form produk menampilkan nama dompet.
- [ ] Offline: pindah saldo → "belum terkirim" di mutasi, terkirim saat online.
- [ ] Tombol kembali HP di halaman mutasi → kembali ke daftar, bukan keluar aplikasi.

## Uji Android build #34 (ukuran huruf, Produk pill, form produk, Rp0 abu-abu)
- [ ] Semua tab: judul 24, teks daftar lebih kecil & tipis; angka kartu hitam tetap besar.
- [ ] Given hari tanpa transaksi sah (mis. Kam, 17 Des), When dibuka di Penjualan, Then "Rp0" abu-abu.
      Given Laporan hari ini belum ada penjualan, Then Untung Rp0 abu-abu.
- [ ] Produk: nama panjang ("Paket Data Telkomsel Combo Sakti 30 GB 28 Hari") turun baris utuh, tidak terpotong;
      pill harga hitam kanan bawah; pill sumber & stok kiri; jual < modal → pill merah "Rugi 500".
- [ ] Simpan produk bernama "Pulsa  Telkomsel" (2 spasi) → tersimpan "Pulsa Telkomsel".
- [ ] Form: Jenis = 3 tombol (Barang/Digital/Jasa); ganti jenis → kategori bawaan ikut berganti.
- [ ] Ketuk Kategori/Provider/Sumber modal → lembar dari bawah, semua pilihan terlihat sebagai pill;
      pilih → lembar tertutup & nilai berubah; ketuk area gelap / ✕ / tombol kembali HP → hanya lembar tertutup.
- [ ] Ketik "Kategori baru" → keyboard muncul, lembar ikut naik (isian tidak tertutup); + → langsung terpilih.

## Ukuran huruf baru (semua halaman) — DIKERJAKAN build #34 (Login tidak diubah)
Masalah: huruf terasa kebesaran walau setelan HP Nuril di ukuran TERKECIL (fontScale ≈ 1, layar 393 dp) → sebab di aplikasi.
Draf (lebar 393, ukuran diambil dari kode): `docs/design/ukuran-huruf/banding-laporan.png`, `banding-penjualan.png`.
- Judul halaman 28 → 24 (`type.title`).
- Teks/angka daftar 15–16 → 14–15; ketebalan turun (label 500, nilai 600; nama produk di kartu 700 → 600 15).
- Label kecil (Modal/Jual, jam, cara bayar, label stat) turun 0,5–1 (12–12,5); judul seksi 14 → 13; tab 700 → 600.
- TETAP: angka kartu hitam (Laporan 22, Untung Penjualan 28) — angka terpenting, sengaja paling menonjol.
- Tetap mengikuti setelan font HP (jangan matikan allowFontScaling); angka panjang pakai adjustsFontSizeToFit.

## Desain Laporan per periode — DISUKAI Nuril, DITUNDA sampai Dompet/Transfer/Biaya ada
Masalah: halaman menjawab "hari ini?" dan "sebulan?" sekaligus → Pendapatan/Untung muncul 3×, 3 judul, 4 kotak setara.
Draf: `docs/design/laporan-periode/laporan-periode.png` (ukuran huruf baru).
- Pilihan periode di atas: Hari ini | 7 hari | 30 hari (pil, aktif hitam). Satu kartu hitam untuk periode itu;
  kartu "Total" dihapus. Uang masuk ikut periode (dari `byMethod` dailySummary, tanpa ubah data).
- Hari ini: jalan pintas "Lihat N transaksi hari ini" → Penjualan. 7/30 hari: daftar Per hari (bisa diketuk).
- Catatan Nuril: bawah tab "Hari ini" terasa kurang → kelak diisi posisi uang per dompet ("uangku ada di mana?").
- Rumus wajib saat Transfer/Tarik tunai ada: pendapatan = admin saja, nominal titipan masuk mutasi Dompet,
  bukan Pendapatan (jurnal harus seimbang; perubahan total semua dompet = untung).
- Ide dari cara isi ulang Nuril (20 Des): Nuril isi besar ke ShopeePay (gratis transfer terbatas), pecah ke
  e-wallet lain, porsi lebih untuk yang paling cepat habis, isi ulang ke agen sekaligus saat semua habis.
  → Laporan bisa menampilkan "uang keluar per dompet" per periode (dari jurnal) = dasar menentukan porsi.
  Angka ini dipakai untuk keputusan (bukan metrik pajangan). Pindah saldo gratis dicatat biaya 0.

## Ditunda: jeda cold start ±1,4 detik (Nuril, 20 Des — dicatat, belum dikerjakan)
Video 42114 (build #42): ikon ditekan → ±1,4 dtk layar gelap polos → animasi logo. Bukan timer kita: Android
memuat Hermes/JS, Firebase, font. Arah bila dikejar: ukur dulu (log waktu tiap tahap), tunda modul yang tak
dipakai layar pertama, periksa ukuran bundle. Splash bawaan berlogo ditolak dulu (Android 12+ memotong jadi
lingkaran → logo melompat saat Intro mulai).

## Peta jalan fitur (dicatat atas instruksi Nuril, 18 Des) — urutan = ketergantungan
Prinsip: **satu angka satu sumber**. Setiap uang bergerak dicatat sebagai jurnal double entry; aplikasi MENOLAK
jurnal tidak seimbang (debit = kredit). Saldo dompet = jumlah mutasinya, tidak pernah diketik terpisah.
1. [~] **Dompet** (DIKERJAKAN build #35, draf `docs/design/dompet/`; gabungan "Dompet & saldo modal" + "Mutasi saldo", keputusan Nuril): daftar dompet (Laci tunai,
       BSI, DANA, Saldo server …) + total; ketuk → mutasi (masuk hijau, keluar merah) + saldo berjalan;
       tombol "Pindah saldo" (setor laci → BSI dll). "Sumber modal" produk = dompet.
   [ ] **Pengaturan → Data referensi**: daftar LABEL saja (Kategori, Satuan …) untuk dropdown.
       Entitas yang punya angka (dompet, pelanggan) TIDAK di sini — punya halaman sendiri.
2. [ ] **Buku pelanggan**: nama tersimpan; Utang (kini teks bebas `debtor`) ditautkan ke pelanggan.
3. [ ] **Biaya operasional** (listrik, sewa, gaji …) dibayar dari dompet → Laporan bisa membedakan
       untung kotor (jual − modal) dan untung bersih (− biaya).
       Keputusan 20 Des (Nuril): admin bank saat ISI ULANG SALDO (pindah saldo) = biaya operasional → diolah di Laporan.
       Satu kejadian dicatat SEKALI: biaya pindah saldo sudah tercatat otomatis (akun `fee`) → fitur Biaya operasional
       dan Laporan MEMBACA jurnal itu, bukan meminta diketik ulang. Biaya bank TRANSFER pelanggan tetap beban pokok
       (sudah di untung kotor transaksi itu) → jangan dimasukkan lagi ke biaya operasional (dobel).
       Teks ⓘ kartu hitam TIDAK diubah ("admin bank" di situ = admin isi ulang saldo).
4. [~] **Transfer & Tarik tunai** (DIKERJAKAN 20 Des, menunggu uji HP — lihat "Uji Android Transfer") (bank & e-wallet): pendapatan = ADMIN saja; nominal titipan = mutasi dompet.
       Biaya bank (mis. BI-FAST 2.500) = beban. Form perlu pilihan "Admin: dipotong dari transfer / tunai terpisah".
       Contoh uji (Given–When–Then):
       - Given transfer 500.000 admin 5.000 tunai, biaya bank 2.500, When disimpan, Then Laci +505.000,
         BSI −502.500, Pendapatan 5.000, Beban 2.500, total dompet +2.500 = untung.
       - Given tarik tunai 300.000, pelanggan transfer 305.000 ke BSI, When disimpan, Then jurnal
         BSI D 305.000 / Kas K 300.000 / Pendapatan admin K 5.000 (seimbang).
       - Given admin dibayar tunai terpisah, Then BSI D 300.000, Kas D 5.000 & K 300.000, Pendapatan K 5.000.
       **Keputusan diskusi 20 Des (Nuril):**
       - Transfer/Tarik tunai = JASA → tampil di daftar Penjualan (untung = admin − biaya bank) DAN otomatis
         jadi mutasi Dompet, dari SATU jurnal (seperti penjualan pulsa sekarang). Pindah saldo tetap di Dompet saja.
       - Admin dari pelanggan = PENDAPATAN; admin yang kita bayar (bank, agen lain saat isi ulang saldo) = BEBAN.
         Nominal titipan bukan pendapatan (konsep agen vs prinsipal, PSAK 72).
       - Kartu hitam Penjualan = UNTUNG KOTOR (jual − modal), diberi ⓘ (build #44). Untung BERSIH
         (untung kotor − semua beban, termasuk admin pindah saldo) hanya di Laporan.
       - Celah sekarang: beban `fee` di jurnal pindah saldo belum dikurangkan di mana pun → wajib masuk Laporan.
         Kasus nyata Nuril: admin jasa 5.000, isi ulang BSI lewat agen lain kena 5.000 → untung bersih 0.
       - ⓘ "Untung hari ini" TIDAK ditambah apa pun lagi, juga setelah untung bersih ada di Laporan (Nuril: sudah cukup, jangan panjang).
       - "Nominal yang diputar" TIDAK ditampilkan (vanity metric: tak ada keputusan yang bergantung padanya;
         saldo per dompet sudah menjawab kapan isi ulang). Tetap ada di jurnal bila kelak perlu analisis.
       - Dicatat SESUDAH transaksi selesai → form = catatan cepat (tanpa status menunggu), ingat dompet terakhir; admin terisi dari tarif bertingkat (lihat bawah).
       - Draf form: scratchpad trf-draf.png (Pilih produk → tombol Transfer/Tarik tunai → lembar; Ditambah/Dipotong).
       - Dropdown platform pelanggan berisi nama lengkap bank + e-wallet Indonesia: Transfer → "Tujuan",
         Tarik tunai → "Dari". TANPA logo/ikon bank, TANPA warna/lencana inisial (keputusan Nuril 20 Des).
       - Platform pelanggan (bank/e-wallet) hanya KETERANGAN; jurnal hanya sisi kita: Transfer = Laci +, dompet −;
         Tarik tunai = dompet +, Laci −. Bank↔e-wallet bukan jenis baru. "Transfer dari/Masuk ke" = dompet mana pun.
       - Biaya bank otomatis: sesama platform 0, bank→bank beda bank 2.500 (batas BI-FAST); pasangan lain
         (bank↔e-wallet) = ingat biaya terakhir untuk pasangan yang sama. Tarif e-wallet TIDAK ditulis di kode.
       - "Tukar saldo" (tanpa tunai, mis. GoPay → DANA kita → BRI pelanggan) TIDAK dibuat: Nuril tidak menerimanya
         (juga melindungi rekening dari dana tak jelas).
       - Batas kotak uang naik dari 9 ke 10 digit (maks Rp9.999.999.999), keputusan Nuril 19 Des; berlaku untuk
         SEMUA MoneyInput, dikerjakan bersama build Transfer. Lebar "9.999.999.999" = 58 + 13×11,5 = 207,5 dp (< 220).
         GWT: Given kotak Nominal kosong, When ketik 99999999999 (11 digit), Then tampil 9.999.999.999 utuh,
         digit ke-11 diabaikan, tidak terpotong di layar 393 dp.
       - Penjaga salah ketik = SALDO DOMPET, bukan ambang angka (Nuril: modal < 2 juta, transfer besar ditolak).
         Transfer: nominal + biaya bank > saldo "Transfer dari" → peringatan merah "Saldo BSI tidak cukup · sisa RpX".
         Tarik tunai: nominal (− admin bila dipotong) > saldo Laci tunai → peringatan sama.
         Peringatan TIDAK memblokir Simpan (saldo di aplikasi bisa tertinggal dari m-banking); menunggu persetujuan Nuril.
       - Bentuk: HALAMAN PENUH, bukan bottom sheet (usul Nuril 20 Des, draf trf-draf4.png): 7 isian + keyboard
         tidak muat di lembar; isi digulir (ScrollView), tombol Simpan menempel di footer (pola Pindah saldo #39);
         lembar "Pilih tujuan" muncul di atas halaman, bukan lembar di atas lembar (Modal kedua mencuri fokus).
       - Admin bertingkat (tarif Nuril 19 Des): nominal < 1.000.000 → 5.000; ≥ 1.000.000 → 10.000.
         SAMA untuk Transfer dan Tarik tunai (dikonfirmasi Nuril 20 Des) → satu tabel tarif.
         Terisi otomatis saat nominal diketik, tetap bisa diubah per transaksi (pelanggan langganan/diskon).
         Tarif disimpan di data usaha (bisa diubah di Pengaturan), BUKAN ditulis mati di kode.
         GWT: When nominal 999.999 → admin 5.000; 1.000.000 → 10.000; admin diubah manual lalu nominal diubah
         → admin manual TIDAK ditimpa.
       - Tarif e-wallet kecil (Nuril 20 Des): tujuan/asal e-wallet (DANA, GoPay, ShopeePay, …) DAN nominal < 20.000
         → admin 3.000. Berlaku Transfer/top-up & Tarik tunai. Top-up e-wallet = Transfer ke e-wallet (bukan jenis baru).
         Urutan tarif: e-wallet < 20.000 → 3.000; < 1.000.000 → 5.000; ≥ 1.000.000 → 10.000 (semua bisa diubah).
         Strategi Nuril: punya akun GoPay/DANA/ShopeePay sendiri → transfer sesama platform, biaya 0.
         Biaya tersembunyinya = isi ulang saldo dompet-dompet itu (beban `fee` pindah saldo → wajib di Laporan).
4b. [x] **Potongan / diskon** (ide Nuril 20 Des; DIKERJAKAN 20 Des — lihat "Masukan Nuril 42172–42173"):
       - Daftar potongan siap pakai di Pengaturan, mis. "Rp2.000", "Rp3.000", "Bebas admin" (= potongan sebesar admin).
       - Dipilih di keranjang kasir DAN lembar Transfer/Tarik tunai (pill/dropdown "Potongan"), bukan ketik bebas,
         supaya tarif tetap konsisten dan setiap potongan tercatat.
       - Akuntansi: potongan BUKAN beban, melainkan PENGURANG PENDAPATAN (akun kontra `discount`, PSAK 72).
         Jurnal: pendapatan dicatat penuh (kredit tarif), potongan didebit terpisah. Laporan:
         Pendapatan kotor − Potongan = Pendapatan bersih; untung sama, tapi pendapatan tidak digelembungkan.
       - Cek batas 6 baris jurnal: penjualan + potongan bisa mencapai 6 (kas, revenue, cogs, stock, receivable, discount).
       - Rules: `acc` sudah string bebas → tidak perlu ubah rules; tambah tes jurnal dengan baris discount.
       - GWT: Given admin 5.000 & potongan "Rp2.000", When simpan, Then pelanggan bayar 3.000, untung kartu hitam 3.000,
         Laporan: pendapatan 5.000, potongan 2.000.
4c. [x] **Tambah modal & Ambil uang pribadi (prive)** (usul Nuril 20 Des, dikerjakan 20 Des — GWT di bawah):
       - Tambah modal = uang pribadi pemilik masuk ke dompet usaha, kapan saja: Dompet (D) / Modal pemilik (K).
         Bukan pendapatan, bukan pindah saldo (tidak mengurangi dompet lain). "Isi saldo awal" = tambah modal pertama
         → kelak bisa disatukan (satu tombol, satu jalur jurnal).
       - Prive = pemilik mengambil uang usaha untuk keperluan pribadi: Prive/Modal (D) / Dompet (K). Bukan beban →
         tidak mengurangi untung, tapi mengurangi uang di dompet. Tanpa ini, uang laci "hilang" tanpa jejak.
       - Hanya pemilik. Rules: kind jurnal baru (mis. 'capital', 'drawing') atau pakai 'opening' + kind baru prive
         → perlu ubah rules + tes emulator.
       - DIBANGUN: kind jurnal 'capital' (w:<dompet> +, equity −) dan 'drawing' (drawing +, w:<dompet> −).
         Prive punya akun sendiri `drawing` → Laporan kelak bisa tampilkan "Diambil pemilik". Tidak menyentuh
         revenue/cogs/fee → untung tidak berubah. Rules: hanya pemilik (tes emulator 81 lolos).
       - Tampilan (prive-draf2.png): Dompet → "Tambah dompet" pindah ke tombol + bulat di kepala; tombol
         "Pindah saldo" + "Uang pemilik". Rincian dompet: footer "Pindah saldo" + "Uang pemilik" (dompet terpilih).
         Lembar: Tambah modal | Ambil pribadi, dropdown "Masuk ke"/"Diambil dari" (bawaan Laci tunai), Jumlah (satu ⓘ),
         catatan, pratinjau. Saldo kurang → peringatan merah, TIDAK diblokir (uang di laci bisa lebih dari catatan).
       - [ ] Given Laci 1.000.000, When Uang pemilik → Ambil pribadi 100.000 "Belanja dapur", Then Laci 900.000,
             mutasi Laci "Ambil pribadi · Belanja dapur −100.000", kartu Untung di Penjualan TIDAK berubah.
       - [ ] Given BSI 0, When rincian BSI → Uang pemilik → Tambah modal 500.000, Then dropdown sudah "BSI",
             BSI 500.000, mutasi "Tambah modal · Uang pribadi masuk +500.000", Laporan pendapatan tidak berubah.
       - [ ] Given Laci 50.000, When Ambil pribadi 80.000, Then muncul "Saldo Laci tunai hanya Rp50.000." tapi tetap
             bisa disimpan.
       - [ ] Given login kasir, Then tombol +, Pindah saldo, Uang pemilik tidak tampil.
5. [ ] **Tutup buku & rekap kas**: uang menurut aplikasi vs uang dihitung di laci/rekening → selisih dicatat.
6. [ ] **Laporan** terakhir — pakai desain "Laporan per periode" di atas, isi bawah "Hari ini" = posisi dompet.

## Fitur berikutnya (urutan diskusi 18 Des)
- [~] **Hitung ulang dari transaksi** — DISEMBUNYIKAN (keputusan 18 Des): tidak berguna setelah Nuril mulai
      dengan data bersih. Kode `src/lib/recount*.ts` + `RecountSheet.tsx` disimpan sebagai cadangan.
      Pengaturan → Data (baris hanya tampil untuk pemilik). Baca dari SERVER, hanya jalan bila semua data
      sudah terkirim; pratinjau dulu; tulis setelah "Betulkan". Stok & catatan penjualan tidak diubah.
      Given data uji Nuril, When Periksa angka, Then pratinjau "Pulsa Telkomsel 10.000: 2 → 3" dan
      ringkasan harian tidak berubah; When Betulkan, Then Produk menampilkan Terjual 3 dan ekspor produk Terjual 3;
      When Periksa lagi, Then "Semua angka sudah cocok".
- [ ] **Undang karyawan** (desain, belum dikerjakan):
      - Kode undangan dipakai **SEKALI, hanya saat karyawan pertama kali bergabung**. Bukan tiket harian.
        Setelah bergabung, karyawan langsung bisa mencatat setiap hari tanpa kode dan tanpa HP pemilik.
      - Pemilik: Pengaturan → Karyawan → Undang kasir → kode 6 huruf, berlaku 7 hari, sekali pakai → kirim WA.
      - Karyawan: login akun Google sendiri → "Gabung ke usaha" → masukkan kode → pemilik tekan **Terima**.
      - Akses berhenti hanya bila pemilik mengeluarkannya. Hak kasir ditegakkan di rules.
      - **Wajib sebelum ada kasir**: rules saat ini membolehkan SEMUA anggota menulis `sold` & `dailySummary`
        bebas (perlu untuk increment saat menjual). Kasir nakal bisa mengubah angka. Perketat (mis. hanya
        increment yang cocok dengan penjualan, atau pindahkan ke Cloud Functions) sebelum kasir pertama.

## Ditunda (diputuskan Nuril)

- [ ] P3 Pelunasan utang — uang masuk, BUKAN penjualan baru (pendapatan tidak dihitung dua kali)

## Temuan foto 42230 (build #52) — angka uang tercetak dobel ✅
Penyebab: kotak asli memakai warna teks `transparent`, yang diabaikan Android → angka mentah
"20000" tercetak di bawah tampilan "20.000". Di bawah 1.000 tak terlihat karena keduanya sama persis.
Perbaikan: kotak asli disembunyikan dengan `opacity: 0`; tes penjaga di `tests/money.test.mjs`.
- [ ] Given Tarif admin berisi 20.000 / 3.000 / 1.000.000 / 5.000 / 10.000, When halaman dibuka, Then setiap angka tampil sekali, tidak tebal menumpuk.
- [ ] Given kotak Nominal di Transfer, When mengetik 1500000, Then tampil 1.500.000 bersih tanpa bayangan dan tanpa kedip.
- [ ] Given kotak berisi 20.000, When diketuk, Then angka tersorot hijau dan ketikan pertama menggantinya.

## Temuan video 42238 (build #53) — kotak uang "aneh" ✅
Hasil analisis 1664 frame:
1. Lembar Uang pemilik/Pindah saldo **melompat naik-turun** setiap kotak kosong ↔ terisi (mis. frame 1243→1244),
   karena baris pratinjau "Laci tunai +5.000 · bukan pendapatan" muncul-hilang. Kini baris itu selalu ada.
2. **Kursor asli tak terlihat bisa di tengah angka** (ketukan memindahkannya; frame 1330–1470 tiap ketukan
   berganti sorot/kursor), padahal kursor yang digambar selalu di kanan → angka bisa masuk/terhapus di tengah.
   Kini `applyMoneyEdit`: tambah & hapus selalu di ujung kanan; hanya sorotan nyata yang diganti.
3. Kotak melebar tiap digit sehingga "Rp" bergeser (frame 1307→1308). Kini lebar tetap.
- [ ] Given Uang pemilik → Tambah modal, When mengetik 5 lalu menghapusnya, Then lembar tidak bergerak sedikit pun.
- [ ] Given Jumlah 5.800.000, When ketuk kotak di bagian kiri angka lalu ketik 1, Then menjadi 58.000.001 (bukan 581.000.000).
- [ ] Given Jumlah 5.800.000 tersorot hijau, When ketik 7, Then menjadi 7.
- [ ] Given mengetik 5 → 5.000.000, When diamati, Then "Rp" dan tepi kotak tidak bergeser.

## Pengeluaran + tab "Lainnya" + halaman Akun ✅ (draf-pengeluaran-3)
- Jurnal `expense`: Beban `expense:<jenis>` (D) / Dompet (K). Kasir & pemilik boleh mencatat; rules memaksa
  bentuk 2 baris (beban positif + satu dompet). Batal = jurnal balik `unexpense` (ref), hanya pemilik.
- Biaya admin bank dari Pindah saldo (akun `fee`) ikut otomatis sebagai "Biaya admin bank".
- Jenis bawaan 7 + "Lainnya"; pemilik bisa menambah (maks 12) → `business.expenseTypes` [{id,name}].
- Profil pemilik `business.ownerProfile` {name, address}; judul bagian akun = nama tulisan pemilik.
- [ ] Given tab bawah, Then tab ke-5 bernama "Lainnya" dengan ikon ⋯.
- [ ] Given Lainnya, Then paling atas bagian berjudul nama pemilik berisi satu kartu akun (label Pemilik/Kasir).
- [ ] Given ketuk kartu akun (pemilik), When isi Nama pemilik & Alamat lalu Simpan, Then judul bagian berganti ke nama itu; tombol Keluar ada di halaman Akun.
- [ ] Given kasir membuka Akun, Then tidak ada kolom nama/alamat, hanya Keluar.
- [ ] Given Lainnya → Pengeluaran → Catat: Listrik 300.000 dari Laci tunai, Then kartu hitam +300.000, batang Listrik muncul, saldo Laci tunai −300.000 (Dompet → mutasi "Listrik").
- [ ] Given pindah saldo dengan biaya admin 2.500, Then Pengeluaran menampilkan "Biaya admin bank 2.500".
- [ ] Given kasir mencatat pengeluaran, Then baris bertuliskan "oleh kasir"; rincian "Dicatat oleh: Kasir"; kasir tidak melihat tombol Batalkan.
- [ ] Given pemilik → rincian → Batalkan pengeluaran, Then baris dicoret "Batal (salah catat)", total berkurang, uang kembali ke dompet.
- [ ] Given Catat → Jenis → "+ Tambah jenis" "Iuran keamanan" (pemilik), Then jenis tersedia & terpilih; "listrik" ditolak karena sudah ada.
- [ ] Given ‹ Nov 2026 di kartu hitam, Then menampilkan pengeluaran November; › mati di bulan ini.
- Lanjutan: Laporan untung bersih (penjualan − beban), pilihan bulan di Uang pemilik disamakan (di dalam kartu hitam).

## Hapus data percobaan ✅ (keputusan Nuril: tanpa PIN, cepat)
Letak: Lainnya → "Semua tersimpan di server" → halaman Data di server → Hapus data (pemilik saja).
Rules: pemilik boleh menghapus sales/journal/dailySummary; kasir tetap tidak bisa (diuji).
- [ ] Given pemilik, When Lainnya → Semua tersimpan di server, Then halaman "Data di server" berisi status sinkron & 3 pilihan hapus.
- [ ] Given "Transaksi saja" → Hapus data → konfirmasi Hapus, Then Penjualan & Laporan kosong, Pengeluaran Rp0, saldo semua dompet 0 ("Atur saldo awal" muncul), produk tetap.
- [ ] Given "Transaksi + stok produk", Then stok barang & terjual 0, daftar produk tetap.
- [ ] Given "Semua data usaha", Then produk hilang, dompet selain Laci tunai hilang, Laci tunai saldo 0; nama usaha/tarif/diskon tetap.
- [ ] Given ada data "belum terkirim", Then tombol Hapus data mati dengan peringatan.
- [ ] Given tanpa internet, When Hapus data, Then muncul "Gagal mengambil data… tersambung internet" dan tidak ada yang terhapus.
- [ ] Given kasir, Then halaman Data di server hanya menampilkan status sinkron.

## Catat transaksi: nama 2 baris + filter kategori ✅ (foto 42277, pilihan A)
- [ ] Given produk "Paket data Telkomsel Combo Sakti 14GB 30 hari", Then namanya tampil utuh (maks 2 baris), harga tetap di kanan.
- [ ] Given Catat transaksi, Then di bawah Transfer/Tarik tunai ada chip Semua · Pulsa · Paket Data · … (hanya kategori yang dipakai, digeser ke samping).
- [ ] Given ketuk "Paket Data", Then judul "Paket Data · N produk", hanya paket data, terlaris di atas; ketuk lagi → kembali Semua.
- [ ] Given filter "Paket Data" + cari "by.u", Then hanya paket by.U.
- [ ] Given hanya ada 1 kategori, Then baris chip tidak tampil.

## Temuan Nuril 20 Des — "Ada saldo awal yang belum diisi" setelah Tambah modal (selesai)
Tanda `opened` dompet hanya diubah oleh "Isi saldo awal". Setelah Hapus data, Laci tunai kembali `opened=false`;
Tambah modal 4.000.000 tidak mengubahnya, jadi Total tetap dianggap "belum lengkap".
- Given Laci tunai belum diisi saldo awal, When pemilik Tambah modal 4.000.000 ke Laci tunai,
  Then saldo awal dianggap Rp0: peringatan di bawah kartu hitam hilang, "Isi saldo awal" tidak muncul lagi.
- Given dompet belum diisi saldo awal, When pemilik Ambil pribadi, Then tanda tidak berubah.
- Given lembar Isi saldo awal dengan jumlah kosong, Then tombolnya "Kosong, mulai dari Rp0" dan menyimpan saldo awal Rp0.
- Nama usaha pindah dari Lainnya → Pengaturan ke halaman Akun (pemilik bisa ubah; kasir hanya melihat).
  Bagian Pengaturan hanya tampil untuk pemilik.

## Permintaan Nuril 21 Des — navbar, Profil usaha, catatan Pindah saldo (selesai)
Draf: navbar Pengeluaran, Lainnya + Laporan, kartu Profil usaha, Pindah saldo + Catatan.
- Given navbar, Then urutannya Penjualan · Produk · Dompet · Pengeluaran · Lainnya (Laporan keluar dari navbar).
- Given Lainnya → Catatan usaha, Then ada baris "Laporan · Hari ini · Rp<untung>"; ketuk → halaman Laporan dengan tombol kembali;
  ketuk baris hari → tab Penjualan hari itu.
- Given Akun, Then kartu "Profil usaha" berisi Nama usaha, Nama pemilik, Alamat (ikon; kosong = "Belum diisi").
  When pemilik mengetuk kartu → lembar "Profil usaha" berisi 3 kolom, Simpan → kartu langsung terisi.
- Given Pindah saldo dengan catatan "Setor hasil jualan minggu ini", Then riwayat kedua dompet menampilkan catatan itu
  menggantikan "Pindah saldo" (+ " · + biaya admin" di dompet asal bila ada biaya). Catatan kosong / jurnal lama → tetap "Pindah saldo".
- Catatan: peran kasir belum bisa dipakai (tidak ada fitur undang anggota); jangan merancang aturan khusus kasir
  sampai fitur itu benar-benar dibutuhkan.

## Permintaan Nuril 21 Des — tombol hijau & tambah produk cepat (selesai)
Draf: hijau.png (pilihan B), cepat.png.
- Given tab Dompet, Then "Pindah saldo" hijau mint (tombol utama), "Uang pemilik" tetap putih; halaman mutasi & Uang pemilik ikut.
- Given tab Pengeluaran, Then "Catat pengeluaran" hijau mint, sama dengan "Catat transaksi"/"Tambah produk".
- Given Catat transaksi, When ketuk + di kanan atas, Then form Tambah produk (sama dengan tab Produk) terbuka di layar itu.
- Given cari "Pulsa XL 25rb" tidak ketemu, When ketuk Tambah "Pulsa XL 25rb", Then form terbuka dengan nama terisi.
- When produk baru disimpan, Then langsung masuk keranjang (jumlah 1, modal kosong = 0) dan tombol Bayar muncul.

## Permintaan Nuril 21 Des — navbar mengembang, slide penuh, ikon Pengeluaran (selesai)
Draf: draf-navbar-transisi.mp4 (pilihan X).
- Given navbar, Then tab aktif = pil hitam ikon + nama yang melebar halus (280 ms), tab lain hanya ikon.
- Given ketuk tab di kanan, Then layar lama keluar ke kiri dan layar baru masuk dari kanan (320 ms, slide penuh);
  ke kiri sebaliknya. Kedua layar tetap ter-mount selama animasi, animasi di UI thread. "Kurangi animasi" dihormati.
- Ikon Pengeluaran: tas belanja (bag-handle), juga di tombol "Catat pengeluaran".
- Belum teruji di HP: kehalusan slide penuh di Xiaomi Nuril — cek semua tab (terutama Dompet & Lainnya).

## Video 42330 — slide antar tab masih "lag" (perbaikan, menunggu bukti video berikutnya)
Analisis 386 frame: arah & durasi slide benar, tapi hampir setiap perpindahan punya 1 frame beku di tengah slide
(mis. posisi 65% → 36% → 36% → 9%), lalu melompat. Dugaan: layar tujuan dibangun dari nol + data datang
tepat di tengah animasi.
- Perbaikan: tab yang pernah dibuka tetap ter-mount dan hanya digeser (posisi dihitung di UI thread dari shared value);
  Catat transaksi jadi lapisan di atas tab (tidak membongkar tab); tombol kembali HP hanya ditanggapi tab yang terlihat.
- Given rekaman layar pindah tab berikutnya, Then tidak ada frame beku di tengah slide setelah kunjungan pertama tiap tab.

## Catatan batasan yang disengaja (diputuskan Nuril, 21 Des — tidak diperbaiki)
- `saleLines` (src/lib/wallets.ts): satu penjualan memotong paling banyak 3 dompet modal (2 jika ada diskon);
  sumber ke-4 dst. digabung ke akun stok, karena jurnal maksimal 6 baris (rules menolak lebih). Total modal
  dan keseimbangan jurnal tetap benar, hanya saldo dompet sumber ke-4 dst. tidak terpotong.
  Aman karena penjualan multi-sumber tidak pernah terjadi (Nuril mengendalikan pengisian). Usulan "perbaikan"
  Copilot ditolak: bisa membuat 7 baris dan ditolak server.
- Catatan Pindah saldo: catatan yang persis berbunyi "Biaya admin <angka>" tidak ditampilkan
  (dianggap catatan lama buatan sistem).

## Rilis 1.0.0 = build #63 (`736e8c9`) — keputusan Nuril 21 Des
- Keystore baru lolos: APK #63 bertanda tangan SHA-256 `3A:40:92:A8:…:6E:53:EE:9E`, login Google & data utuh (video 42355).
- Slide antar tab (build #62) lolos uji Nuril.
- [ ] Nuril membuat Release `v1.0.0` di GitHub dengan **target commit `736e8c9`** (proxy sesi Claude menolak push tag).

## 1.1.0 — permintaan Nuril 21 Des (video 42355, draf tekan.png, tentang.png, rekap.png)
- **Tombol tidak pucat saat ditekan**: semua tombol (pil, Dompet, bulat, stepper, +, Transfer/Tarik tunai,
  Catat pengeluaran) memakai warna sedikit lebih gelap + mengecil 3%, bukan transparansi.
  - Given tombol hijau "Pindah saldo", When ditekan-tahan, Then tetap hijau padat (lebih gelap), latar abu tidak tembus.
- **Hari usaha 04.00–03.59** (kios tutup ±01.00): `src/lib/day.ts` dipakai Penjualan, Laporan, Pengeluaran, Dompet, ekspor.
  - Given penjualan Sel 22 Des 00.30, Then masuk Penjualan & rekap **Sen 21 Des**.
  - Given penjualan Sel 22 Des 04.05, Then masuk Sel 22 Des.
  - Ekspor "Bulan ini" dimulai tgl 1 pukul 04.00; kolom Tanggal = hari usaha.
  - Catatan: transaksi lama yang tercatat 00.00–03.59 sebelum 1.1.0 tetap memakai tanggal lamanya.
- **Laporan = rekap tutup kios** (+ tombol Salin untuk Google Sheet).
  - Given Laporan, Then: ‹ hari › · untung bersih · Hasil (Pendapatan, HPP, Untung kotor, Pengeluaran, Untung bersih)
    · Posisi uang saat tutup per dompet (Laci → Server → E-wallet → Bank) + Total kas · Salin rekap · riwayat 30 hari.
  - Saldo = saldo dompet dikurangi mutasi sesudah akhir hari usaha → rekap kemarin tetap tepat walau disalin besok.
  - When "Salin rekap untuk Google Sheet" → tempel di Sheet, Then satu baris masuk ke kolom: Tanggal (dd/mm/yyyy),
    tiap dompet, Total kas, Pendapatan, HPP, Untung kotor, Pengeluaran, Untung bersih (angka tanpa titik).
  - "Pertama kali? Salin bersama judul kolom" → dua baris (judul + nilai).
  - Ketuk hari di riwayat → rekap hari itu; "Lihat transaksi" → tab Penjualan.
  - Syarat: setiap aplikasi server & e-wallet dibuat sebagai dompet sendiri di tab Dompet.
  - Urutan malam: hitung laci → cocokkan → catat kulakan (Pindah saldo) → salin rekap.
- **Versi semantik**: app.json `1.1.0`; build dari tag `v1.1.0` = **Rilis**, build lain = **Uji** (`1.1.0-uji.<build>`).
- **Tentang aplikasi** (Lainnya → Aplikasi): logo, Versi, Build, Kode versi (salin), Tanggal build,
  "Salin info versi untuk laporan bug", teks pilihan C.

## Backlog: keuangan pemilik (dicatat 21 Des, belum dibangun)
- Kekayaan RILCELL akhir bulan = total kas + nilai stok fisik + piutang − utang.
- Investasi khusus RILCELL — tunggu rekap harian berjalan sebulan.
- Buku pribadi Nuril di Google Sheet; "Investasi ke RILCELL" = Tambah modal, "Pemasukan dari RILCELL" = Ambil pribadi;
  direkonsiliasi tiap akhir bulan dengan Dompet → Uang pemilik.

## Temuan Nuril 21 Des, build #64 (video 42424): baris & kartu masih hilang saat ditahan
- Sebab: warna tekan baris memakai `colors.field` (#F1F3F4), sama persis dengan `colors.background`.
  Perbaikan di build #64 hanya menyentuh tombol; baris dan kartu terlewat padahal sudah terlihat di video 42355.
- Perbaikan: satu token `colors.pressed` untuk semua baris, kartu, dan item daftar.
- [ ] Given tab Lainnya, Produk, Dompet, Pengeluaran, When baris/kartu ditahan, Then berubah abu lebih gelap dari latar,
  bentuk kartu dan lingkaran ikon tetap terlihat.
- Dijaga `tests/theme.test.mjs`: gagal bila gaya tekan memakai warna latar atau opacity.

## Laporan & Salin rekap baru — permintaan Nuril 21 Des
- **Bug diperbaiki**: biaya admin Pindah saldo (akun `fee`) tidak ikut Pengeluaran di Laporan; tes lama memakai nama akun yang salah.
- **Untung bersih** = penjualan produk + admin jasa − HPP − pengeluaran + selisih laci. Nominal transfer/tarik tunai bukan pendapatan.
- **Biaya bank** transfer = angka yang tercatat di tiap transaksi (bukan angka tetap), masuk Pengeluaran.
- **Pelunasan bon**: jurnal `move` + `meta.act` settle/unsettle, `ref` = penjualan. Boleh sebagian. Hanya pemilik (rules tidak berubah).
  - Given bon 12.000 (modal 10.500), When dilunasi 5.000 lalu 7.000, Then uang +12.000, untung tetap 1.500, bon hilang dari daftar.
  - Given bon sudah menerima uang, When Batalkan transaksi, Then diminta membatalkan pelunasannya dulu.
- **Hitung fisik laci**: jurnal `move` + `meta.act` count, lawan akun `cashdiff`; saldo laci disamakan dengan hitungan.
  - Given catatan 1.012.000, When fisik 1.007.000, Then selisih −5.000, untung turun 5.000, besok mulai dari 1.007.000 tanpa terpotong lagi.
  - Hari lama tidak bisa dihitung bila laci sudah dihitung sesudahnya.
- **Salin rekap**: selalu 2 baris, 20 kolom (`COLUMNS` di `src/lib/recap.ts`, urutan jangan diubah); terkunci sampai laci dihitung.
- Kartu Penjualan: "Masih utang" menjadi "Bon" (angkanya bon hari itu, sudah dilunasi atau belum).

## Temuan Nuril 22 Des (build #66)
- **Pengeluaran 5.000 "tidak memotong laci": bukan bug.** Mutasi 06.13 = −2.505.000 (pindah 2.500.000 + biaya 5.000);
  terlihat bulat karena ada Tambah modal 5.000 pukul 06.12.
- **Penjualan digital tanpa dompet sumber**: dulu diam-diam masuk akun `stock`. Sekarang diperingatkan sebelum simpan (`uncutSources`), boleh "Tetap simpan".
  - Given produk Digipos dan dompet Digipos belum ada, When Simpan, Then muncul "Modal tidak memotong saldo".
- ~~BELUM_ADA~~ dibatalkan hari itu juga, lihat bawah.
- **Hitung laci tanpa mengintip**: catatan, saldo laci, dan total disembunyikan di Laporan sampai hitungan fisik disimpan.
  - Given laci 100.000 dan pengeluaran 5.000 dari laci, When fisik 95.000, Then catatan 95.000, selisih 0, untung −5.000.

## Temuan Nuril 22 Des (build #67): nama server terkunci di kode
- WeKios & Digipos muncul di Laporan padahal dompetnya belum dibuat. Pengguna lain bisa memakai aplikasi server berbeda.
- Laporan dan kolom HPP_…/Saldo_… di rekap sekarang mengikuti dompet yang dibuat pemilik. Tidak ada dompet = tidak ada baris/kolom.
- `HPP_Fisik` menjadi `HPP_Lainnya` (juga berisi modal digital yang dompetnya belum ada). Pilihan sumber modal bawaan tinggal "Grosir".
- Membuat dompet baru menambah kolom: Sheet lama perlu disisipi kolom yang sama. Judul selalu ikut tersalin.

## Salin jurnal (keputusan Nuril 22 Des, menggantikan rekap satu baris)
- Tombol di Laporan menyalin tabel Tanggal · Akun · Keterangan · Debit · Kredit, diringkas per akun dari jurnal asli (`journalSheet.ts`).
- Tanpa judul: judul cukup sekali di Sheet. Tanggal = hari usaha. Kas & bank = perubahan hari itu, bukan saldo.
- Pembatalan transaksi hari lama masuk ke hari pembatalannya, jadi baris lama di Sheet tidak perlu diubah.
- Given jual tunai 100.000 modal 80.000, When salin, Then Kas D 100.000, Penjualan K 100.000, HPP D 80.000, dompet server K 80.000.

## Pemeriksaan menyeluruh 22 Des (build #69, video 42504) → build #70
Draf: `docs/design/audit-70/draf.png`.
- **Laporan melompat ke tengah**: kartu menyusut jadi putaran saat ganti hari. Sekarang susunan tetap (angka "…"), dan ketuk hari di riwayat menggulir ke atas.
  - [ ] Given Laporan digulir ke bawah, When ketuk satu hari, Then halaman naik mulus dan tanggal hari itu terlihat; barisnya bercentang hijau.
- **Untung bersih di mana-mana**: riwayat & menu Lainnya = angka Laporan (`netHistory`). Kartu tab Penjualan ditulis "Untung kotor".
- **CSV**: kolom baru "Diskon"; Untung sudah dipotong diskon.
- **Stok** "1.000" = seribu; tulisan yang tidak terbaca ditolak.
- **Saldo awal** tidak ditawarkan lagi untuk dompet yang masih bersaldo.
- **Laci hitung fisik** tetap; uang sesudahnya ditulis "Sesudah dihitung".
- **Total hari lama** tetap memuat dompet yang kini nonaktif.
- **Jurnal 12 baris** (dulu 6; rules ikut): sampai 8 sumber modal per transaksi. Lebih dari itu digabung ke Persediaan.
- **Status server** memantau dompet dan data usaha, tanpa angka jumlah.
- **Pembayaran**: pengutang, catatan, dan diskon tetap saat mengubah barang; uang diterima diisi ulang karena total berubah.

## Halaman Riwayat + Uang pemilik di Laporan (disetujui & dibangun 23 Des, menunggu uji di HP Nuril)
Draf: `docs/design/riwayat/draf.png` (angka contoh).
- Lainnya → Catatan usaha → Riwayat: semua kejadian uang per hari usaha, terbaru di atas; ketuk → debit & kredit. Hanya untuk dilihat.
- **Aturan wajib (Nuril 23 Des)**: Tambah modal dan Ambil pribadi ada di Riwayat, tapi hanya tampil untuk pemilik.
- Transaksi batal tetap tampil sebagai dua kejadian. Penjualan tanpa jurnal ikut tampil, ditandai "tanpa jurnal".
- "Lihat transaksi" membuka detail penjualan di lembar yang sama (termasuk Batalkan / Pulihkan).
- Pelunasan bon masuk saringan Dompet; pindah saldo berbiaya admin tampil di Dompet dan Pengeluaran.
- Laporan: bagian "Uang pemilik" (Tambah modal termasuk saldo awal, Ambil pribadi), khusus pemilik, tidak mengubah untung.
- **Syarat sebelum kasir pertama masuk**: modal & ambil pribadi masih terlihat anggota di mutasi dompet dan Salin jurnal,
  dan rules masih mengizinkan semua anggota membaca jurnal. Tutup keduanya dan kunci di rules.

## Pelunasan & pill Piutang (disetujui & dibangun 23 Des, menunggu uji di HP Nuril)
Draf: `docs/design/piutang/draf.png` (angka contoh). Usulan Nuril:
- Penjualan: dua tombol, Pelunasan (kiri) dan Catat transaksi (kanan). Pelunasan → nama → Bayar → Simpan.
- Satu orang satu baris, bon paling lama di atas; bayar sebagian memotong bon paling lama dulu (satu jurnal per bon).
- Riwayat: pill Piutang = bon baru + pelunasan. Bon tetap ada di pill Penjualan.
- Laporan: satu baris total piutang tanpa nama; angka hari lampau = posisi saat tutup, tidak berubah karena pelunasan sesudahnya.
- Sekalian: garis tipis 1 piksel di antara baris Riwayat (dugaan: celah antar potongan kartu; baris kini saling menindih 1 titik, hasilnya perlu dilihat di HP).
- **Syarat sebelum kasir pertama masuk**: rules hanya mengizinkan pemilik mencatat pelunasan (jurnal `move`). Buka khusus pelunasan untuk kasir.
- Orang dikenali dari nama yang diketik (huruf besar & spasi diabaikan): dua orang bernama sama tergabung.

## Sisa bon & perjalanan bon (disetujui & dibangun 23 Des, menunggu uji di HP Nuril)
Draf: `docs/design/sisa-bon/draf.png` (angka contoh).
- Penjualan: pelunasan tampil sebagai kartu di daftar, tidak ikut Pendapatan, Untung, atau jumlah transaksi.
- Riwayat: judul "Pelunasan <nama>", keterangan memuat sisa sesudah pembayaran itu.
- Detail pelunasan dan detail transaksi bon: "Perjalanan bon" (dibuat, tiap cicilan, pembatalan, sisa).

## Persediaan sebagai dompet (disetujui & dibangun 23 Des, menunggu uji di HP Nuril)
- Dompet bernama "Persediaan" (jenis server, sumber modal) menampung nilai barang; kulakan = Pindah saldo Laci → Persediaan.
- Barang fisik yang sumber modalnya kosong atau bukan dompet otomatis memotong dompet itu. Tanpa dompet itu: seperti dulu.
- Jumlah stok tetap ditambah sendiri di produk.
- **Jenis dompet "Barang"** (temuan Nuril 23 Des: belum ada jenis yang cocok, "Server" harus dihafal). Nama terisi "Persediaan", selalu sumber modal,
  tidak menerima pembayaran, tidak ikut Total uang; tampil di bagian "Barang" di Dompet dan Laporan. Dompet Server bernama "Persediaan" tetap dikenali; ganti lewat Ubah dompet.

## Biaya admin menyebut tujuannya (disetujui & dibangun 23 Des, menunggu uji di HP Nuril)
- Daftar Pengeluaran "asal → tujuan"; rincian "Untuk: Pindah N ke X" + catatan; mutasi dompet asal "+ admin N". Dibaca dari jurnal, catatan lama ikut.
- **#77:** "Biaya admin bank" jadi "Biaya admin"; Pindah saldo menyimpan "Dipotong oleh" (asal / tujuan, boleh dikosongkan, `meta.feeBy`). Asal/tujuan tunai = "Agen / loket". Catatan lama tidak menebak.

## Total harta di Laporan (temuan Nuril 24 Des, dibangun, menunggu uji di HP Nuril)
- Baris "Total harta" = uang + deposit + barang + piutang pada akhir hari usaha; tertutup sampai laci dihitung.
- Judul di Dompet jadi "Uang + deposit" bila ada dompet server, karena "Total uang" di Laporan tidak memuat deposit.

## Hitung uang per pecahan (konsep Nuril dari Google Sheet, 24 Des; dibangun, menunggu uji di HP Nuril)
- Isi hitungan laci: tabel 500 s.d. 100.000 (koin & kertas 1.000 satu baris) atau ketik total, lalu "Apakah hitungan ini sudah benar?".
- Hanya total yang disimpan; rincian lembar tidak. Saldo catatan tetap tidak ditampilkan sebelum disimpan.

## Nomor akun (usul Nuril 24 Des; dibangun, menunggu uji di HP Nuril)
- Salin jurnal: kolom B = nomor akun (daftar di `src/lib/accountCodes.ts`). Sheet lama perlu satu kolom kosong di B.
- Dompet: nomor otomatis menurut jenis, disimpan di dokumen dompet, tidak bisa diubah (rules).

## Transfer dibayar nanti (temuan Nuril 24 Des, dibangun, menunggu uji di HP Nuril)
Draf: `docs/design/transfer-utang/draf.png` (nama & angka contoh).
- Halaman Transfer: "Pelanggan bayar: Tunai | Utang". Utang wajib bernama; Laci tidak bertambah, tagihannya jadi piutang.
- Nilai bon = talangan + admin (`owedOf`), sedangkan pendapatan tetap hanya admin. Dilunasi lewat Pelunasan seperti bon lain.
- Tarik tunai tidak punya pilihan ini.

## Kartu untung ikut tergulir di Penjualan (temuan Nuril 24 Des, dibangun, menunggu uji di HP Nuril)
- Daftar transaksi dulu hanya dapat sekitar 47% tinggi layar. Kini kartu untung ikut naik, baris "Transaksi" menempel di bawah judul.
- Judul, tanggal, Pelunasan, Catat transaksi, dan navbar tetap diam.
- **Ditunda (hanya kenyamanan):** tanda "Lunas" hijau menggantikan "Utang" di daftar bila bonnya sudah lunas. Kerjakan bila Nuril sering memencet kartu hanya untuk mengecek.

## Produk lebih lega, Lainnya lebih bersih (temuan Nuril 25 Des, dibangun, menunggu uji di HP Nuril)
- Produk: "Tambah produk" jadi tombol + di kepala halaman; kategori ikut tergulir, kolom cari diam.
- Lainnya: baris menu tanpa nilai di kanan; ikon awan hanya muncul saat ada data belum terkirim / offline.
- Penjualan: garis samar 1 piksel di bawah baris "Transaksi" (sejak #81) dihilangkan.
- **Keputusan:** tidak ada tarik-untuk-refresh. Data sudah langsung diperbarui, dan nama/harga di penjualan lama sengaja tetap seperti saat dijual.

## Bayar sebagian, Pembayaran layar penuh, pengingat bon (usul Nuril 25 Des, dibangun, menunggu uji di HP Nuril)
- Utang di Pembayaran dan Transfer: "Dibayar sekarang" + "Masuk ke". Disimpan satu batch: bon penuh, lalu pelunasan pertama. Jurnalnya sama dengan cara dua langkah.
- Pembayaran satu layar penuh, bukan Modal (dua Modal berurutan sering gagal muncul di Android).
- Catatan bon tampil di daftar bon Pelunasan. **Keputusan:** jatuh tempo cukup di Catatan, tanpa kolom tanggal.
- Pengingat 20.00 setiap hari selama masih ada bon (`src/lib/reminder.ts`), dijadwalkan di HP. Tanpa nama & jumlah. Perlu dibuktikan di Xiaomi.
- **Sebelum ada kasir:** rules menolak jurnal `move` dari kasir, jadi "Dibayar sekarang" oleh kasir akan ditolak bersama penjualannya. Buka khusus pelunasan dulu.

## Admin tarik tunai dibayar terpisah (temuan Nuril 25 Des, dibangun, menunggu uji di HP Nuril)
- Tarik tunai: Ditambah | Dipotong | Terpisah. Terpisah = kirim pas, terima pas, admin dibayar sendiri; "Admin masuk ke" Laci tunai atau dompet lain (`trx.adminTo`).
- Satu jurnal, tanpa Pindah saldo pura-pura. Admin tunai: jurnalnya sama dengan Dipotong, hanya layarnya yang menulis sesuai kejadian.
- **Transfer juga (Nuril 25 Des, build #86):** Ditambah | Dipotong | Terpisah. Pelanggan bayar pas, kita kirim pas, admin masuk ke Laci tunai, dompet lain, atau dompet pengirim sendiri.
- Transfer Terpisah + Utang: bonnya hanya nominal, admin dianggap sudah diterima. Admin yang ikut diutang = pilih Ditambah.

## Build #85: hari berganti 00.00, hitung laci kapan saja, Laporan satu layar (Nuril 25 Des)
**Masalah 1:** tanggal di KeudeQu tidak sinkron dengan riwayat aplikasi server, bank, dan e-wallet. Contoh: voucher terjual 25 Des 01.19, tercatat 24 Des.
**Masalah 2, AKARNYA:** hitung laci dikejar jam 04.00. Batas itu dibuat supaya laci sempat dihitung setelah tutup, dan batas itulah yang membuat tanggal tidak sinkron.

**Dikerjakan:**
1. Hari berganti 00.00 mulai **26 Des 2026** (`src/lib/day.ts`). Hari lama tetap 04.00-03.59 karena jurnal tidak bisa diubah; 25 Des hari peralihan (04.00-23.59).
2. Hitung laci kapan saja, dicocokkan dengan catatan saat itu, selisihnya masuk tanggal menghitung. Hari lama tidak dihitung mundur.
3. Salin jurnal selalu terbuka, tidak menunggu laci dihitung.
4. Tanggal kejadian asli di detail transaksi, Pelunasan, kartu piutang, Riwayat, daftar Dompet dan Pengeluaran, dan CSV.
5. Laporan satu layar: untung, total harta, enam kotak yang jumlahnya = total harta, rincian di lembar bawah, tanggal di kanan atas (docs/design/laporan/draf.png).
6. Kepala hitam hanya di Penjualan. Keputusan Nuril: semua tab hitam = berlebihan dan mirip semua. Ikon warna-warni ditolak.

**Contoh yang harus benar:**
- Given voucher terjual 26 Des 00.30, When dilihat di Penjualan, Laporan, Salin jurnal, dan CSV, Then semuanya 26 Des.
- Given transaksi lama 25 Des 01.19 (hari pembukuan 24 Des), When dibuka detailnya atau diekspor, Then tertulis 25 Des 01.19; untung hari 24 Des tidak berubah.
- Given laci 26 Des belum dihitung, When dihitung 27 Des 01.30 kurang 5.000, Then selisih masuk 27 Des dan jurnal 26 Des tetap bisa disalin.
- Given laci hari ini belum dihitung, When Laporan dibuka, Then angka laci dan Total harta disembunyikan sampai dihitung.

**Konsekuensi:** jualan sebelum dan sesudah tengah malam masuk dua laporan. Jurnal hari ini yang disalin sebelum 00.00 belum lengkap bila masih ada jualan sesudahnya.
**Hilang dari Laporan:** daftar 30 hari beserta totalnya. Gantinya nanti laporan per periode (minggu/bulan), belum dikerjakan.

## Build #87: bayar campur, tunai + satu dompet (temuan Nuril 25 Des, dibangun, menunggu uji di HP Nuril)
**Masalah:** pelanggan membayar satu voucher dengan tunai dan DANA. KeudeQu hanya mengenal satu cara bayar, jadi harus dicatat tunai penuh lalu Pindah saldo pura-pura.
- Pembayaran > Tunai: "Uang diterima" kurang dari total, muncul "Sisa ... lewat", pilih dompet. Jumlah sisanya dihitung sendiri, tidak diketik.
- Dompet harus dipilih; tidak pernah otomatis, supaya salah ketik uang tunai tidak menjadi bayar campur.
- Data: `paymentMethod: 'cash'` + `split: { id, name, amount }`. Satu jurnal, pembatalan membalik keduanya.
- Given total 17.000, When uang diterima 12.000 dan sisanya DANA, Then laci +12.000, DANA +5.000, penjualan 17.000, untung tidak berubah.
- Batas: tunai + satu dompet, hanya penjualan produk. Dua dompet tanpa tunai belum bisa.
- **Sebelum ada kasir:** rules belum memeriksa isi `split` (jumlahnya antara 0 dan total).

## Build #88: Hitung uang, avatar, nilai di bawah judul (Nuril 26 Des, dibangun, menunggu uji di HP Nuril)
**Masalah:** keyboard HP menutupi pecahan dan totalnya saat menghitung uang di laci.
1. Hitung laci: papan angka sendiri (`src/components/PieceCounter.tsx`), delapan pecahan dan total selalu terlihat. "Ketik total" tetap memakai keyboard HP karena isiannya satu. Draf: docs/design/hitung-uang/draf.png.
2. Lainnya > Hitung uang: alat yang sama untuk uang apa saja. Tidak menyimpan dan tidak mengubah catatan. "Hitung lagi" bertanya dulu karena tombolnya di tempat yang sama dengan "Lanjut".
3. Penjualan dan Laporan: nilai untung pindah ke bawah judulnya, rata kiri.
4. Akun > ketuk foto: 11 avatar bawaan, atau kembali ke foto Google. Disimpan di dokumen usaha (`ownerAvatar`), jadi hanya pemilik. Gambar sumber: docs/design/avatar.

- Given hitungan 7 x 500 dan 13 x 1.000, When dilihat totalnya, Then 16.500; laci baru berubah sesudah "Ya, sudah benar".
- Given Hitung uang dari Lainnya, When dihitung berapa pun, Then saldo laci dan jurnal tidak berubah.
- Tidak dikerjakan: unggah foto sendiri (butuh izin galeri dan tempat penyimpanan). Avatar untuk kasir menunggu fitur karyawan.

## Build #89: formulir Transfer & tarik tunai tanpa menggulir (video Nuril 26 Des, dibangun, menunggu uji di HP Nuril)
**Masalah:** angka penentu (dibayar, dikirim, untung) ada paling bawah, jadi harus digulir setiap mencatat. Akibatnya Ditambah dan Dipotong gampang tertukar.
- Tiga angka selalu di atas tombol Simpan: Pelanggan bayar, Kamu kirim, Untung (Tarik tunai: Pelanggan kirim, Kamu serahkan). Biaya bank, admin terpisah, dan uang muka bon ditulis kecil di bawah angkanya.
- Tunai | Utang satu baris di kartu utama. Nama penerima/catatan dan diskon dilipat; kalau terisi, isinya tetap terlihat saat dilipat.
- Terpisah dan Utang masih digulir sedikit karena ada isian tambahan, tetapi tiga angka tetap terlihat.
- Given nominal 40.000 dan admin 5.000, When Dipotong, Then bayar 40.000 dan kirim 35.000; When Ditambah, Then bayar 45.000 dan kirim 40.000.
- Jurnal tidak berubah, hanya tampilannya.
- Usul, belum dikerjakan: baris "Diterima pelanggan" di detail transaksi Dipotong, karena judulnya memakai nominal.

## Build #90: Laporan Hari | Bulan (Nuril 26 Des, dibangun, menunggu uji di HP Nuril)
**Masalah:** akumulasi untung hilang dari Laporan sejak build #85, hanya bisa dilihat di Sheet.
- Laporan: pilihan Hari | Bulan. Bulan berisi untung bersih, untung per sumber (penjualan, transfer, tarik tunai), pengeluaran per jenis, ambil pribadi dibanding untung bersih, dan untung per hari (ketuk = laporan hari itu).
- Dihitung dari rekap harian yang sama dengan layar Hari (`src/lib/monthReport.ts`), jadi jumlah harian selalu sama dengan sebulan.
- Biaya bank transfer masuk Pengeluaran, sama seperti layar Hari. Karena itu jumlah Untung per sumber = Pendapatan - HPP.
- Tidak dijumlahkan: saldo, bon, dan total harta (posisi, bukan arus), tambah modal, nominal titipan pelanggan.
- Ambil pribadi hanya tampil untuk pemilik. Datanya masih bisa dibaca kasir lewat rules, lihat syarat sebelum ada kasir.
- Given ambil pribadi 220.000 dan untung bersih 190.000, When Bulan dibuka, Then merah "Lebih 30.000 dari untung bersih, ini memakan modal".
- Belum: minggu dan tahun.

## Build #91: pembagian laba (disetujui Nuril 26 Des, dikerjakan 27 Des)
Draf: docs/design/pembagian-laba/draf.png.
- Bawaan: Tanam modal 50%, Ambil pribadi 30%, Dana cadangan 20%. Bisa diubah di Lainnya > Pembagian laba (pemilik), jumlah wajib 100%.
- Laporan > Bulan, kartu "Pembagian laba". Bulan berjalan: perkiraan saja. Bulan selesai: tombol "Bagi laba", periksa, lalu catat sekali.
- Yang dibagi = untung bersih - untung dari bon bulan itu yang belum dibayar (diubah di #108, dulu seluruh bon). Rugi atau nol: tidak ada tombol bagi.
- Satu bulan hanya bisa dibagi sekali (juga saat offline atau diketuk dua kali).
- Ambil pribadi di tengah bulan memotong jatah bulan itu.
- Jurnal: Ambil pribadi (prive) dan Pindah saldo ke dompet cadangan. Tanam modal tanpa jurnal (laba ditahan), jangan dicatat sebagai Tambah modal.
- Cadangan tetap harta usaha, bukan pengeluaran. Sudah mencapai batas: bagiannya menjadi modal.
- Saldo laci atau dompet asal kurang: beri peringatan.
- Pembagian pertama yang disarankan: laba Januari 2027, awal Februari.

- Given yang dibagi 200.000, When 50/30/20, Then modal 100.000, pribadi 60.000, cadangan 40.000.
- Given jatah pribadi 60.000 dan sudah diambil 25.000, When dibagi, Then Ambil pribadi yang dicatat 35.000.
- Kelebihan Ambil pribadi mengurangi bagian modal; sisa pembulatan masuk modal (usulan, tidak ditolak Nuril).
- Tanda "sudah dibagi" = `meta.share` di jurnalnya, jadi ikut hilang bila data percobaan dihapus. Mencatat perlu jawaban server dulu (HP baru bisa belum tahu bulan itu sudah dibagi).
- Uang pribadi dari pembagian dihitung untuk bulan yang dibagi, tidak memotong jatah bulan uangnya diambil.
- Cadangan hanya ke dompet jenis Bank atau E-wallet: dompet Tunai kedua ikut terhitung sebagai isi laci.
- Belum ada: membatalkan pembagian yang salah catat.

### Tambahan #91 (a): filter di Catat transaksi (permintaan Nuril 27 Des, dikerjakan)
Draf: docs/design/filter-produk/filter.png.
- Tombol corong di samping Cari produk. Isi: Kategori, Provider, Sumber modal. Provider hanya muncul bila kategorinya memakai provider.
- Pilihan hanya yang punya produk; tombol menyebut jumlah hasil. Ganti kategori: provider yang tidak cocok lepas.
- Chip kategori dan filter selalu sama. Filter aktif tampil sebagai label dengan tombol lepas. Kosong lagi setiap layar dibuka.

### Tambahan #91 (b): wajib isi sebelum simpan produk (permintaan Nuril 27 Des, dikerjakan)
Draf: docs/design/filter-produk/wajib-isi.png.
- Keputusan Nuril 27 Des: Modal dan Harga jual wajib ada sejak produk pertama kali dibuat, semua jenis termasuk Jasa; sesudahnya tetap bisa diubah.
- Wajib: Nama, Kategori, Provider (bila barisnya tampil), Sumber modal, Modal, Harga jual, Stok (barang). Satuan kosong = pcs.
- Kosong berbeda dengan 0: modal 0 dan stok 0 boleh bila diketik; harga jual harus lebih dari 0. Sekarang harga jual kosong tersimpan sebagai 0.
- Jasa dengan modal 0: Sumber modal tidak diminta.
- Semua yang kurang ditandai merah sekaligus, layar menggulir ke yang pertama, isian lain tidak hilang.
- Berlaku juga saat Ubah produk. Produk lama yang belum lengkap tetap bisa dijual. Rules server tidak diperketat dulu.

## Build #92: Rekonsiliasi (permintaan Nuril 27 Des, dikerjakan)
Gambar: docs/design/rekonsiliasi/jadi.png (angka contoh).
- Lainnya → Rekonsiliasi (pemilik): Kas Tunai, Bank, E-wallet, Server, Persediaan. Satu-satunya tempat menghitung laci; tombolnya hilang dari Laporan. Kotak laci yang belum dihitung membuka Rekonsiliasi.
- Keputusan Nuril: HANYA membandingkan. Lembar "pilih penyebab" dibatalkan karena terlalu banyak cabang; sebabnya dicatat sendiri di Pengeluaran atau tempat lain, lalu dicocokkan lagi. Saldo, stok, dan untung tidak diubah.
- Kas Tunai tetap Hitung laci: selisih masuk laporan dan saldo laci disamakan.
- Angka catatan baru tampil setelah Cocokkan ditekan. Selisih tetap tampil di daftar sampai dicocokkan lagi.
- Bank, e-wallet, server dinilai per hari; persediaan per bulan, boleh dicicil.
- Hasil cek terakhir disimpan di dokumen usaha (`recon`), rules tidak berubah.
- Belum ada: riwayat hasil cek lama; Hapus data tidak menghapus hasil cek terakhir.

## Ditunda ke 2027: Bunga dompet (Nuril 28 Des, sambil riset)
**Masalah:** e-wallet/bank berbunga saldonya naik sendiri, jadi selisih dengan KeudeQu.
- Rancangan: persen bunga dan tanggal masuk diisi per dompet. KeudeQu menghitung dari saldo akhir hari, lalu pada tanggal itu bertanya "sudah masuk?". Pemilik mencocokkan dengan aplikasinya, baru dicatat. Tidak pernah dicatat otomatis tanpa konfirmasi.
- Tampil sebagai pendapatan di luar usaha, terpisah dari Penjualan. Bisa sekalian menampung cashback saldo dan bonus.
- Contoh OVO Nabung (dokumen produk Superbank, cetak 14/09/2026): saldo x 5% x hari / 365; pajak 20% bila saldo di atas 7,5 juta.
- Belum pasti, perlu dicek dari riwayat asli: dibayar tanggal 28 dan memakai saldo akhir hari (dari FAQ Saku, umur dokumen tidak diketahui); aturan pembulatan.
- Given saldo 100.000 mengendap 30 hari dan bunga 5%, When tanggal masuk tiba, Then perkiraan 411 ditawarkan; When pemilik mengubahnya menjadi angka di aplikasi, Then angka itu yang dicatat.

## DIBATALKAN 30 Des: Bukti transfer (usul Nuril 28 Des)
- Detail transaksi Transfer: Tambah bukti dari galeri (utama), file (Byond tidak bisa screenshot, hanya unduh), kamera (cadangan). Tidak wajib.
- Firebase Storage perlu paket Blaze. Usul: gambar dikecilkan sekitar 100 KB, disimpan di Firestore (batas 1 MiB per dokumen, gratis 1 GiB), terpisah dari transaksi supaya daftar tetap ringan.
- Slip memuat nama dan nomor rekening: hanya anggota usaha, ada batas simpan.
- Perlu dicek: slip unduhan Byond berupa gambar atau PDF.

## Build #93: kartu utang kuning (Nuril 28 Des, disetujui)
- Penjualan: kartu bon yang belum lunas berwarna kuning, label Utang tetap ada. Lunas = abu-abu lagi. Kartu Pelunasan tetap abu-abu.
- Nama dompet Bank/E-wallet: tulisan pencarian menjadi "Cari atau ketik nama lain", karena tombol "Pakai nama ini" tidak ditemukan.
- Given bon dibayar sebagian, When daftar Penjualan dibuka, Then kartunya masih kuning; When dilunasi, Then abu-abu.

## Build #94: Pengingat (Nuril 28 Des, disetujui)
- Lainnya -> Pengingat (pemilik saja, dijaga rules): tanggal dicatat otomatis, catatan, tanggal berakhir (bawaan besok), tombol Selesai. Lencana angka di barisnya dan di ikon tab Lainnya.
- Lewat tanggal tetap berlencana sampai Selesai. "Sudah selesai" menampilkan 20 terakhir, bisa Kembalikan.
- Notifikasi tanggal berakhir jam 13.00, tanpa isi catatan. Dicatat setelah 13.00 untuk hari yang sama = 20.00. Beberapa catatan di jam yang sama = satu notifikasi. Diketuk = membuka Pengingat.
- Tidak menyentuh saldo, jurnal, atau untung. Data di `reminders/{id}`.
- Belum ada: mengubah catatan (Selesai lalu tulis lagi); Hapus data tidak menghapus pengingat.
- Given 2 catatan belum selesai, When satu ditekan Selesai, Then lencana menjadi 1 dan notifikasinya batal bila tidak ada catatan lain di tanggal itu.

## Build #95: kartu bon lunas dan ⓘ di Bon (Nuril 28 Des)
- Perbaikan build #93: penjualan bon tetap bertanda `debt` setelah lunas, jadi kartunya tetap kuning. Sekarang lunas dibaca dari jurnal: abu-abu bertulisan "Lunas". Dibayar sebagian = tetap kuning.
- Penjualan: ⓘ di judul Bon, karena angkanya (bon yang dibuat hari itu) berbeda dari Laporan (sisa bon semua hari).
- Given bon 12.000, When dibayar 10.000, Then kuning; When sisanya dibayar, Then abu-abu dan "Lunas"; When pelunasannya dibatalkan, Then kuning lagi.

## Build #96: daftar satu layar penuh dengan tepi bawah blur (Nuril 29 Des, disetujui)
- Semua tab dan halaman di dalamnya: daftar sampai ke ujung layar, tombol dan menu mengambang di atasnya, tepi bawah makin kabur (`BottomEdge`). Bentuk menu tidak berubah.
- Blur asli (`expo-blur`) hanya di Android 12+; di bawahnya memudar biasa. Hanya tab yang terlihat yang memasang blur.
- Jarak atas dirapatkan di semua halaman, dan judul semua tab sejajar.
- Harus diuji di HP: kehalusan gulir (termasuk hemat daya). Tersendat = kembali ke memudar (`CAN_BLUR` jadi false).
- Given daftar panjang, When digulir sampai mentok, Then baris terakhir tajam dan tidak tertutup tombol atau menu.

## Build #97: blur tepi bawah jadi halus (Nuril 29 Des, disetujui)
- Perbaikan build #96: `expo-blur` hanya satu kekuatan per kotak, jadi batas antar tingkatnya terlihat sebagai garis rata. Diganti komponen Android sendiri (`modules/edge-blur`): salinan yang makin kabur muncul lewat gradasi yang saling menyambung. `expo-blur` dibuang.
- Ukuran halus: ketajaman tidak boleh turun lebih dari beberapa persen antarbaris piksel (build #96: 84%; rumus baru: 2,4%).
- Android 11 ke bawah tetap memudar. Jarak atas yang rapat dari build #96 tidak berubah.
- Given daftar digulir di Android 12+, When tulisan mendekati tombol atau menu, Then kaburnya naik pelan tanpa garis.

## Build #98: perbaikan layar kosong di build #97 (Nuril 29 Des)
- Sebab: di `EdgeBlurView`, `width`/`height` di dalam blok `RenderNode.apply` terbaca milik RenderNode (0), jadi isi semua tab digambar di area 0 x 0. Data tidak tersentuh.
- Pelajaran: tampilan komponen Android tidak boleh dinilai dari browser. Sebelum dikirim, gambar dengan mesin grafis Android (Robolectric NATIVE, `pixelCopyRenderMode=hardware`): build #97 terbukti kosong di sana, versi ini tampil dan ikut bergerak saat digulir.

## Build #99: blur lebih rendah & ringan, geseran bukan ketukan (Nuril 29 Des)
- Blur mulai 24 dp di atas tombol/menu (dulu 48), 3 lapis (dulu 5), paling kabur 5,5 dp (dulu 9). Patokan: enak dipakai saat hemat daya menyala. Masih berat? Langkah berikutnya: memudar saat hemat daya.
- `components/Pressable`: jari bergeser > 10 dp (`TAP_SLOP`, `lib/tap`) tidak dihitung ketukan; warna tertekan ditunda 70 ms. Semua layar wajib memakainya (dijaga tes). Ketukan cepat tidak terbaca? Longgarkan `TAP_SLOP`.

## Build #100: lebih ringan saat gulir dan pindah tab (Nuril 29 Des: "masih sedikit lag")
- Pindah tab dulu menghitung ulang semua layar yang pernah dibuka. Sekarang layar tab memakai `memo`, dan `MainTabs` mengirim data/fungsi yang tetap (`useMemo`, `useCallback`, `useEvent`). Menambah properti baru ke layar tab: jangan kirim fungsi/daftar yang dibuat ulang tiap menggambar, nanti lagnya kembali. Tanggal dikirim sebagai `today`, supaya tetap berganti lewat tengah malam.
- Blur: tiap lapis hanya setinggi bagian yang terlihat, lapis kedua digambar 1/2 dan ketiga 1/4 ukuran. Tepi bawah dicerminkan supaya tulisan tajam tidak mengintip.
- Alat uji (HP asli belum diukur): blur 29 → 2,5 ms per gambar; kerja pindah tab sekitar 1.000 → 70 ms (perangkat dilambatkan, data dilebihkan). Isi layar sama persis dengan #99.

## Build #101: layar pembuka tidak polos lagi (Nuril 29 Des, draf video dipilih: "Titik bulat jadi huruf")
- Splash Android = kerangka logo (`assets/splash-icon.png`); hanya badan logo, karena lingkaran 192 dp memotong tendanya. Animasi mulai dari gambar yang sama persis (`SPLASH_LOGO`), jadi tidak melompat. Mengganti keputusan lama "splash tanpa logo".
- Animasi: tenda jatuh, mint mengisi, cahaya hijau naik dari tepi bawah, nama KeudeQu di bawah logo muncul huruf demi huruf dari titik bulat. ±1,2 dtk (dulu ±1,7).
- Halaman masuk juga mulai dari kerangka yang sama.
- 1,5-1,7 dtk pertama tetap gelap berkerangka: Android hanya mengizinkan satu warna di sana. Jeda cold start sendiri belum dikerjakan.

## Build #102: animasi pembuka tidak membeku lagi (Nuril 29 Des, video 43639)
- Diukur dari video #101: animasi berhenti 577 + 742 ms, karena Penjualan dibangun bersamaan dengan animasi. Sekarang data usaha diambil selama animasi, halamannya baru dibangun setelah logo utuh (`Intro.onBuilt`), dan layar pembuka memudar setelah penjualan hari ini tampil (`MainTabs.onReady`), paling lama 6 dtk.
- Diuji urutannya: normal, belum punya usaha, gagal dimuat, jaringan macet.

## Build #103: grafik garis di Laporan > Bulan > Untung per hari (Nuril 29 Des, draf 2 dipilih)
- Draf 1 (garis lurus + bulatan) ditolak: kasar. Yang dipakai: garis halus tanpa bulatan, mint memudar di bawahnya, satu garis putus-putus = 0, bagian rugi merah.
- Garisnya kubik monoton (`smoothPath`): lewat tepat di tiap angka dan tidak pernah melewatinya, jadi tidak ada puncak palsu (dijaga tes).
- Hari tanpa catatan di antara dua hari digambar 0. Kurang dari 2 hari: grafik tidak tampil.
- Sentuh atau geser mendatar membaca satu hari; geser tegak tetap menggulir halaman. Daftar hari tetap di bawahnya.

## Build #104: jumlah transaksi di Laporan > Bulan > Untung per hari (Nuril 29 Des)
- Di bawah nama hari, supaya kelihatan harinya sepi atau ramai tapi untungnya tipis. Hitungannya sama dengan tab Penjualan (dijaga tes).

## Build #105: ekspor pembukuan sebulan, Excel (Nuril 30 Des, contoh berkas disetujui)
- Lainnya > Ekspor data > Pembukuan: pilih bulan → satu berkas .xlsx berisi Laba Rugi, Neraca, Neraca Saldo, Jurnal. Untuk diperlihatkan ke orang luar. Hanya pemilik (memuat modal & prive).
- Excel, bukan CSV: butuh beberapa lembar + rumus. Penulis berkasnya buatan sendiri (`xlsx.ts`), tanpa pustaka tambahan.
- Jurnalnya sama dengan Salin jurnal (`journalRows`, ringkas per hari), tapi nama pengutang tidak ikut. Tiga lembar lain = rumus dari lembar Jurnal.
- Saldo awal = semua jurnal sebelum bulan itu; untung lama masuk Laba Ditahan (3102). Wajib online, karena salinan di HP bisa tidak lengkap.
- Diberi peringatan sebelum dibagikan: harta minus, harta ≠ modal, saldo dompet ≠ jurnal.
- (Sudah diperbaiki di #110) Batas: transaksi yang dibatalkan di bulan BERBEDA masuk ke bulan pembatalannya (sama dengan Salin jurnal), sedangkan Laporan > Bulan mengurangi bulan asalnya. Penjualan tanpa jurnal (sebelum ada dompet) tidak ikut. Utang usaha belum dicatat di KeudeQu.

## Build #106: Piutang, uang kios yang dipinjam orang (Nuril 30 Des, docs/design/piutang/draf-pinjaman.png)
- Lainnya > Piutang (hanya pemilik): Siapa, Jumlah, Uang dari, Janji kembali, Untuk apa. Semua wajib. Dibayar lewat Bayar / cicil. Bon pelanggan tetap di Penjualan > Pelunasan.
- Bukan layanan pinjaman, hanya tempat mencatat: karena itu di Lainnya, bukan di Penjualan. Pilihan "Sebab" ditolak, cukup ditulis di Untuk apa.
- Akun baru Piutang Lain-lain (1502). Untung, pendapatan, dan jumlah transaksi tidak berubah. Di Laporan, kotak Bon menjadi Piutang selama ada pinjaman, supaya enam kotak tetap berjumlah total harta.
- Pengingat dibuat bersama piutangnya, dan selesai sendiri saat lunas atau dibatalkan. Tanggal dan jam dicatat otomatis, tidak bisa dimundurkan.
- Batalkan catatan = jurnal balik untuk semuanya, termasuk cicilan. Belum ada pembatalan satu cicilan saja.
- Nama peminjam tidak ikut ke Salin jurnal dan pembukuan, dan disembunyikan dari kasir di Riwayat. Sebelum kasir pertama: sembunyikan juga di mutasi dompet (sama seperti modal dan prive).
- Rules tidak berubah (jurnal `move` memang hanya pemilik); dijaga tes rules.

## Build #107: baris Piutang seragam (Nuril 30 Des)
- Total piutang tidak lagi tampil di menu Lainnya. Totalnya dilihat di dalam halaman Piutang dan di Laporan.
- Simpan slip transfer: DIBATALKAN Nuril 30 Des. Slip aslinya ada di riwayat aplikasi pengirim, dan menyimpan salinannya permanen menambah beban perawatan (jatah Firestore 1 GB).

## Build #108: pembagian laba hanya menahan untung bon (disetujui Nuril 30 Des)
- Dulu seluruh sisa bon dikurangkan dari untung, padahal modalnya tidak pernah masuk untung. Jatah jadi terlalu kecil, paling parah di bon transfer.
- Sekarang yang ditahan hanya untung bonnya. Cicilan menutup modal dulu. Bon yang dijual rugi dan admin terpisah: tidak ada yang ditahan.
- Given untung 96.000 termasuk bon 17.000 bermodal 15.000, When dibagi 30%, Then jatah pribadi 28.200 (dulu 23.700).
- Tetap: untung bon yang ditahan saat bulan dibagi menjadi modal, tidak dibagi lagi walaupun bonnya lunas kemudian.

## Aturan server: batal tidak bisa dobel (disetujui Nuril 31 Des)
- Celah: dua HP membatalkan transaksi yang sama (mis. salah satunya offline) = dua jurnal pembalik, saldo berkurang dua kali.
- Sekarang server menolak perubahan status yang tidak mengubah apa-apa; satu batch, jadi jurnal dan saldo ikut ditolak. Tanpa APK baru.
- Kirim ulang permintaan yang sama selalu ditolak (nomor jurnal dibuat sekali, jurnal tidak bisa ditimpa). HP kedua yang ditolak kembali mengikuti server (diuji di emulator, SDK JavaScript).

### WAJIB sebelum perangkat kedua login (tab, HP lain, atau kasir)
- Diuji di emulator 31 Des, masih bocor bila pemilik memakai dua perangkat: batal pelunasan bon, batal pengeluaran, dan batal piutang bisa dobel; pelunasan masih diterima untuk bon yang sudah dibatalkan perangkat lain.
- Keputusan Nuril 31 Des: tetap jalan saat offline, lalu dikoreksi server. Jadi batch + rules, BUKAN runTransaction (gagal saat offline).
- Arah rancangan (belum dibuat): total pelunasan bersih disimpan di dokumen bon dan diubah dalam batch yang sama dengan jurnalnya; rules memeriksa bon masih aktif, bon batal hanya bila totalnya nol, dan pembatalan tidak melebihi yang diterima. Bon lama belum punya angka ini. Pengeluaran dan piutang juga butuh penanda "sudah dibatalkan" yang bisa diperiksa server.
- Purwarupa pelunasan sudah dicoba di emulator 31 Des (`docs/design/dua-perangkat/`), BELUM dipasang: dua perangkat offline melunasi, membatalkan bon, dan membatalkan pelunasan selalu berakhir ringkasan = histori; ringkasan tanpa jurnal atau angka berbeda ditolak.
- Batas akses rules: melunasi 8 bon dalam satu batch diterima, 10 ditolak. Pelunasan banyak bon harus dipecah.
- Belum tercakup purwarupa: bon lama tanpa ringkasan, uang muka saat bon dibuat, pengeluaran, piutang.
- Pelunasan yang ditolak padahal uangnya diterima: aplikasi memberi tahu dengan jelas ("bon ini sudah lunas, cek laci"), manusia yang memutuskan. Kelebihan bayar dikembalikan ke pelanggan (Nuril 31 Des); yang belum sempat dikembalikan dicatat di Pengingat.
- Usulan 31 Des (belum dibuat): penerimaan uang dan pelunasan bon adalah dua kejadian. Pelunasan yang ditolak tidak boleh hilang: simpan sebagai "Perlu dicek", lalu pemilik memilih. Uangnya memang diterima = Kas (D) / Titipan pelanggan (K), kemudian dikembalikan atau dipakai ke bon lain. Pembayaran yang sama tercatat dua kali = abaikan. Jangan otomatis menambah kas: server tidak tahu uangnya ada atau tidak. Penyelesaiannya hanya boleh sekali.
- Keputusan Nuril 31 Des: "Perlu dicek" tidak menghalangi tutup buku harian, tetapi harus selesai sebelum bagi laba.
- Rules masih mengizinkan pemilik menghapus satu jurnal, walaupun aplikasi hanya punya hapus massal.
- Rules belum mengikat jurnal dengan saldo dompet: akses langsung ke Firestore bisa mengubah salah satunya saja (aplikasi selalu mengirim keduanya dalam satu batch). Arah rancangan, BELUM diuji: jurnal menyimpan perubahan per dompet, dompet menyimpan ID jurnal terakhir, rules mencocokkan dua arah dengan `get()`/`getAfter()`. Berlaku untuk semua jenis transaksi, lalu ditambah aturan khusus (bon aktif, tidak melebihi sisa). Kesulitan: beberapa jurnal untuk dompet yang sama dalam satu batch, dan batas akses dokumen.
- Hapus massal yang terputus di tengah belum diuji: pastikan jurnal, saldo, dan ringkasan tetap cocok atau bisa dilanjutkan.
- Sesudahnya uji di dua Android sungguhan. Untuk tab: periksa tampilan layar lebar; APK hanya arm64.

## Build #110: tutup buku, bulan lama tidak berubah (disetujui Nuril 31 Des)
- Batal di bulan yang sama: penjualannya tidak dihitung, seperti biasa. Batal atau pulih di bulan berikutnya: bulan penjualan tetap, koreksinya masuk hari pembatalan. Laporan, tab Penjualan, dan Excel sekarang sama.
- Given untung Desember 100.000, When penjualan Desember beruntung 2.000 dibatalkan 5 Januari, Then Desember tetap 100.000 dan Januari -2.000 dengan keterangan "Termasuk batal penjualan bulan lain".
- Status dibaca dari jurnal batal/pulih (`closing.ts`), jadi data lama tidak perlu diubah. Jurnal batal baru menyimpan hari penjualannya (`meta.of`).
- Batas: bila pembatalan lintas bulan dilakukan dengan versi sebelum #110, koreksinya muncul di Laporan Bulan tetapi tidak di Laporan Hari.
- Batas: untung bon yang sudah ditahan saat pembagian laba lalu bonnya dibatalkan bulan berikutnya, tetap mengurangi untung bulan itu. Jatah bulan itu sedikit lebih kecil.

## Sebelum kasir pertama: keputusan dan celah (31 Des)
- Keputusan Nuril: kasir boleh membatalkan penjualan sendiri, asal riwayatnya tidak hilang. Jejaknya sudah ada: transaksi tetap tampil, jurnal batal menyimpan pencatat dan waktunya.
- Usulan (belum disetujui): pemilik melihat daftar pembatalan oleh kasir saat tutup kios.
- Celah rules: anggota mana pun bisa membaca semua jurnal (modal, prive, nama peminjam) dan mengubah `balance` dompet tanpa jurnal. Kasir belum bisa mencatat pelunasan bon.

## Hitung laci: temuan 31 Des (keputusan Nuril: tidak dikerjakan; tinjau lagi sebelum kasir pertama)
- Selisih langsung dijurnal begitu "Ya, sudah benar" ditekan. Hitung ulang di hari yang sama mengoreksi penuh. Sesudah ganti hari tidak bisa: koreksinya muncul sebagai selisih kebalikan di hari berikutnya (30 Des +11.000, 31 Des -11.000), dan bisa melewati bulan.
- Saldo laci hari ini tersembunyi di Laporan, tetapi masih terlihat di tab Dompet.
- Usulan: bila hasilnya beda, tanya dulu "Berbeda dari catatan, hitung sekali lagi?" sebelum dijurnal. Persetujuan terpisah baru perlu bila penghitung dan pemilik orang yang berbeda.

## Build #111: pagar Ambil pribadi (permintaan Nuril 31 Des, dikerjakan)
- Form Ambil pribadi menampilkan sisa jatah bulan ini, angkanya dari hitungan yang sama dengan kartu Pembagian laba. Lewat jatah = Simpan terkunci.
- "Ini darurat": alasan wajib, tersimpan sebagai catatan "Darurat: …". Kelebihannya ditulis di jurnal (`meta.next`, `meta.nextAmt`) dan memotong jatah bulan depan, tidak dihitung dua kali.
- Persen baru mulai berlaku bulan depan (`profitShare.steps`). Bulan ini dan bulan lalu yang belum dibagi memakai persen lamanya.
- Laporan → Hari: baris "Ambil pribadi" sekartu dengan Total harta (pilihan A), hanya pemilik dan hanya bila ada. Diketuk: jam, jumlah, catatan.
- Batasnya: jatah bulan lalu tetap diambil lewat Bagi laba. Batas ini dijaga aplikasi, bukan server. Salah catat Ambil pribadi belum bisa dibatalkan, jadi jatahnya ikut terpakai. Darurat yang melebihi seluruh jatah bulan depan tidak diteruskan ke bulan sesudahnya, sisanya mengurangi modal.

## Build #112: produk dipisah per sumber (permintaan Nuril 31 Des, dikerjakan)
- Kategori dipilih dan sumbernya lebih dari satu: daftar dipisah "<Sumber> · N produk", di tab Produk dan Catat transaksi. Satu sumber = tetap satu bagian. "Semua" tidak berubah.
- Catat transaksi: terlaris dulu, di dalam sumber dan antar sumber. Tab Produk: urut nama. "Tanpa sumber" dan "Tidak dijual" di bawah.

## Build #113: kalkulator kembalian (permintaan Nuril 31 Des, dikerjakan)
- Kenapa: kembalian di Pembayaran baru muncul setelah produk dipilih, padahal Nuril mencatat setelah pelanggan pulang.
- Ikon di kepala Penjualan → Belanja (pilih produk dengan jumlah, atau ketik; + untuk barang lain) → Dibayar → Kembalian dan pecahannya.
- "Hitung baru" atau menutup kalkulator memindahkan hitungan yang uangnya cukup ke "Belum dicatat". Catat membuka Pembayaran dengan produk dan uang sudah terisi, keranjangnya terpisah dari "Lanjutkan (n barang)".
- Given hitungan 22.000 dibayar 50.000, When dicatat sebagai 17.000, Then ada peringatan sebelum disimpan (kembaliannya sudah telanjur diberikan).
- Yang dicatat hilang besoknya; yang belum tetap ada. Penanda "Dicatat" otomatis setelah disimpan.
- Batas: daftar hanya di HP ini (berkas `belum-dicatat-<usaha>.json`), hilang bila aplikasi dihapus; tidak masuk laporan. Tanggal penjualan = hari mencatat, bukan hari menghitung. Hitungan yang belum di-"Hitung baru" hilang bila aplikasi dimatikan paksa.

## Build #114: pesan hitung laci menyebut hitungan ini dulu (temuan Nuril 31 Des, dikerjakan)
- Dulu pop-up menyebut total selisih hari itu: hitungan yang pas tetap tertulis "kurang", dan selisih baru yang menutup selisih lama tidak diberitahukan.
- Given total hari ini kurang 11.000, When laci dihitung lagi dan pas, Then "Hitungan ini pas" dan total hari ini disebut di bawahnya.
- Jurnal dan untung tidak berubah. Label di baris Kas Tunai tetap total hari ini.

## Build #115: Produk Digital / Produk Fisik (permintaan Nuril 1 Jan, dikerjakan)
- Kenapa: paket data yang diisi lewat server tercatat sebagai voucher fisik. Nama dan harganya mirip, dan keduanya berdekatan di "Paling sering laku". Akibatnya stok dan saldo server sama-sama selisih.
- Catat transaksi dan Pilih produk di kalkulator bertanya jenisnya dulu; sesudahnya hanya jenis itu yang tampil. Transfer dan Tarik tunai tetap paling atas. Jasa hanya muncul bila ada produknya. Hanya satu jenis = langsung ke daftar.
- Daftar dipisah per kategori (menggantikan "Paling sering laku" dan "Produk lainnya"), terlaris dulu di tiap kategori. Hasil cari juga dipisah dan diberi tanda jenis.
- "Tambah produk lain" kembali ke pilihan jenis.
- Batas: salah memilih jenis, atau mencari langsung dari layar pertama, masih bisa salah ketuk.

## Build #116: pilih hari batal, catat gantinya, batas 01.00 (keputusan Nuril 1 Jan, dikerjakan)
- Kenapa: transaksi 31 Des dibatalkan 1 Jan dini hari, koreksi dan penggantinya masuk Januari.
- Batal penjualan hari lalu: pilih masuk hari transaksi (salah catat, seperti tidak pernah terjadi) atau hari ini (uang dikembalikan hari ini). Hari yang sama: tidak ditanya.
- "Catat gantinya": tidak wajib, selalu ada di transaksi yang batal. Harinya juga dipilih di Pembayaran atau Transfer. Waktu mencatat yang sebenarnya tetap tersimpan (`recordedAt`, `meta.done`).
- Hitung laci dan cocokkan saldo sampai 01.00 masih masuk hari kemarin. Penjualan tetap berganti hari 00.00.
- Bagi laba terbuka tanggal 1 jam 01.00. Sesudah dibagi, batal dan pengganti hanya bisa masuk hari ini.
- Yang sudah tercatat tidak berubah.
- Batas: penjualan biasa yang lupa dicatat tetap masuk hari mencatatnya. Kunci bulan dijaga aplikasi, bukan server; tanpa internet bulan lalu belum bisa dipilih kecuali datanya sudah pasti.

## Build #117: merek di dalam kategori (permintaan Nuril 1 Jan, dikerjakan)
- Form produk mengikuti kategori: Provider (pulsa, data, voucher, Kartu Paket), Merek HP (case, tempered glass, HP), Merek (charger, kabel, earphone, power bank, aksesoris, rokok). Barang berkategori buatan sendiri: Merek boleh kosong. Token Listrik dan jasa: tidak ada.
- Merek tersimpan di field `provider`, jadi rules dan data lama tidak berubah. Pilihan yang pernah diketik hanya muncul di kelompoknya. Ganti kategori ke kelompok lain mengosongkan mereknya.
- Daftar Catat transaksi dan kalkulator dipisah "Voucher · by.U", "Voucher · Telkomsel". Satu merek = tetap satu bagian.
- "Kartu Paket" menggantikan "Perdana" di pilihan; produk yang sudah memakai "Perdana" tidak berubah.
- Kartu Jenis produk sama tinggi.

## Build #118: jarak daftar dari pill kategori (temuan Nuril 1 Jan, dikerjakan)
- Catat transaksi dan Pilih produk di kalkulator: daftar yang digulir berhenti 10 di bawah pill, tidak lagi terpotong menempel.

## Build #119: pembagian laba dari laci dibulatkan (keputusan Nuril 1 Jan, dikerjakan)
- Ambil pribadi dan Dana cadangan yang diambil dari Laci tunai dibulatkan ke bawah ke 1.000; sisanya masuk Tanam modal. Dari rekening atau e-wallet tetap pas.
- Dua-duanya di bawah 1.000 dan dari laci: tidak dicatat, diminta memakai rekening.

## Build #120: bunga, cashback, tujuan QRIS (keputusan Nuril 1 Jan, dikerjakan)
- Dompet → rekening/e-wallet → Catat bunga / cashback (hanya pemilik): ketik saldo asli, selisihnya dicatat. Akun 4201 Pendapatan Lain-lain, baris sendiri di Laporan, ikut dibagi 50/30/20. Ketuk barisnya untuk membatalkan.
- Transfer: baris Cashback. Masuk ke dompet pengirim dan ke pendapatan transfer itu; tidak ditagih ke pelanggan.
- Transfer: QRIS paling atas di Pilih tujuan. Biaya bank bawaan 0, admin sama dengan bank.
- Ditunda (draf saja): untung per produk, Tambah stok dari Tanam modal. Ditinjau akhir Januari.

## Build #121: Transfer & Tarik tunai pakai keypad berkalkulator (desain Nuril 1 Jan, dikerjakan)
- Urutan mengikuti jalannya uang: Dari, Nominal, Ke (Tarik tunai: Dari, Nominal, Masuk ke). Admin, Biaya bank, Cashback satu kartu. Ditambah/Dipotong/Terpisah, Tunai/Utang, nama, diskon dilipat di "Pilihan lain", isinya tetap terbaca.
- Keypad sendiri dengan ×, −, +, =. Perkalian didahulukan, tanpa bagi. Simpan mati selama hitungan belum selesai, minus, atau terlalu besar.
- Kolom yang baru disentuh: angka mengganti isi lama, tanda hitung melanjutkannya. Tahan ⌫ mengosongkan.
- Batas: nama dan "Dibayar sekarang" tetap memakai keyboard HP. Kalkulator kembalian masih bersusunan 7-8-9 di atas, keypad ini 1-2-3 di atas sesuai draf.

## Build #122: Transfer & Tarik tunai dua halaman (desain Nuril 2 Jan, dikerjakan)
- Halaman pertama: Transfer / Tarik tunai, lalu daftar tujuan (QRIS, E-wallet, Bank) atau asal uang pelanggan (tanpa QRIS). Ketuk satu, lanjut ke nominal.
- Halaman kedua: nama tujuan di atas nominal dengan "Ganti", lalu Dari (Tarik tunai: Dari di atas, Masuk ke di bawah). Selebihnya sama dengan #121.
- Kembali dari halaman kedua ke halaman pertama; isian tidak hilang. Mengganti Transfer ↔ Tarik tunai mengosongkan tujuannya saja.

## Build #123: sumber modal, pilihan dari bawah, ikon mata, halaman dalam tanpa menu (Nuril 2 Jan, dikerjakan)
- Catat transaksi dan Pilih produk di kalkulator: kartu per sumber modal menggantikan Produk Digital / Fisik / Jasa (#115). Kartu muncul dari data produk; tanpa sumber = Lainnya. "Atur urutan" (pemilik) tersimpan di `businesses.sourceOrder`.
- Voucher fisik dan paket data tetap terpisah selama sumber modalnya berbeda. Di hasil cari, sumbernya tertulis di tiap baris.
- Tab Produk: dropdown Sumber modal dengan jumlah produk; kategori ikut menyempit.
- Semua dropdown (Select, WalletSelect, PlatformSelect) membuka lembar dari bawah (`PopMenu`), layar tidak bergeser. Tombol kembali HP menutup pilihannya dulu.
- Transfer & Tarik tunai: "Pilihan lain" jadi lembar dari bawah dengan tombol Selesai.
- Laporan: Total harta tidak menunggu laci dihitung (pemilik), dengan keterangan "Laci belum dihitung". Kotak Laci tunai tetap tertutup sampai dihitung.
- Ikon mata: saldo ••••••  di Laporan, Dompet, dan mutasi; tertutup lagi saat pindah tab atau keluar aplikasi. Bukan kunci, hanya penutup.
- Halaman dalam (mutasi dompet, Uang pemilik, semua halaman Lainnya): menu tab menyingkir, blur bawah menipis di garis geser.

## Build #124: gulir ringan, data cepat tampil, jatuh tempo bon (Nuril 2 Jan, dikerjakan)
- Data: satu pendengar dipakai bersama semua layar (`lib/live.ts`), tetap hidup 30 detik sesudah ditutup, isi terakhir diingat. Laporan, bulan, dan mutasi dompet disiapkan dari salinan di HP (`navigation/Ahead.tsx`).
- Gulir: mutasi dompet, Uang pemilik, dan Pengeluaran hanya menggambar baris di sekitar layar (`DayList`); kartu transaksi tidak lagi mengukur angka pendek.
- Blur bawah tetap ada: isi layar difoto sekali, peralihannya lebih panjang. Kecepatannya belum terukur di HP asli.
- Ikon awan baru muncul setelah 2 detik belum terkirim.
- Jatuh tempo bon (`due`, opsional) di Penjualan dan Transfer; tampil di Pelunasan dan rincian transaksi. Tidak bisa diubah setelah disimpan (rules).
- Kalkulator pindah ke samping Pelunasan dan Catat transaksi.
- Transfer: "Pilih tujuan transfer"; Tarik tunai: "Pilih asal uangnya". Dropdown di Pilihan lain melebar di tempat (`Expand`).
- Pindah saldo: "Jumlah masuk", ditambah ringkasan keluar dan masuk sebelum disimpan. Biaya menambah yang keluar.

## Build #125: pola dan gradasi kepala, ikon Rp, jatah pribadi jelas (Nuril 2 Jan, dikerjakan)
- Penjualan: pola kincir di kepala hitam (`PolaHeader`, react-native-svg), diam saat daftar digulir; sudut panel putih sejajar dengan polanya.
- Kartu hitam lain (Dompet, mutasi, Uang pemilik, Pengeluaran, Laporan, Rekonsiliasi, Piutang): hijau tipis dari kanan atas (`heroGlow`). Kartu kembalian di kalkulator tetap polos.
- Laci tunai memakai ikon lembar uang Rp (`Icon`, nama `rupiah`) di semua tempat.
- Dompet: "Uang + deposit" jadi "Total saldo".
- Pembagian laba: Ambil pribadi = jatah, lalu Sudah diambil dan Sisa yang bisa diambil (atau Lebih dari jatah).
- Ditunda: kartu Hasil modal (untung bersih dibanding modal usaha), dilihat lagi setelah sekitar tiga bulan catatan. Alokasi modal tidak dibuat: sudah dijalankan Pembagian laba.
- Usulan, belum disetujui: mengingat halaman dan isian terakhir kalau HP menutup aplikasi.
