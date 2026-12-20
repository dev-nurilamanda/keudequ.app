/**
 * Transfer & Tarik tunai — hitungan murni (tanpa Firebase), mudah diuji.
 *
 * Konter adalah AGEN (PSAK 72): nominal milik pelanggan hanya titipan yang lewat dompet kita,
 * jadi BUKAN pendapatan. Pendapatan = admin; biaya bank = biaya langsung jasa ini (HPP), sehingga
 * untung kotor = admin − biaya bank, sama seperti penjualan biasa (harga jual − modal).
 *
 * Platform pelanggan (BCA, GoPay, …) hanya KETERANGAN: jurnal hanya mencatat sisi kita
 * (Laci tunai dan satu dompet bank/e-wallet).
 */
import { formatNumber } from './format.ts';
import { CASH_WALLET, mergeLines, wacc, type Line, type Wallet } from './wallets.ts';

export type TrxKind = 'transfer' | 'withdraw';
export type PlatformKind = 'bank' | 'ewallet';
export type Platform = { name: string; short: string; kind: PlatformKind };

/** Tarif admin bertingkat milik pemilik (disimpan di dokumen usaha, bisa diubah di Pengaturan). */
export type AdminTariff = {
  /** E-wallet dengan nominal di bawah `smallMax` → `small`. */
  small: number;
  smallMax: number;
  /** Nominal di bawah `midMax` → `mid`; selebihnya → `high`. */
  mid: number;
  midMax: number;
  high: number;
};

/** Tarif Nuril (20 Des): e-wallet < 20.000 → 3.000; < 1 juta → 5.000; ≥ 1 juta → 10.000. */
export const DEFAULT_TARIFF: AdminTariff = { small: 3000, smallMax: 20000, mid: 5000, midMax: 1000000, high: 10000 };

/** Batas biaya BI-FAST antarbank. */
export const BIFAST_FEE = 2500;

const e = (name: string, short = name): Platform => ({ name, short, kind: 'ewallet' });
const b = (name: string, short = name): Platform => ({ name, short, kind: 'bank' });

/** E-wallet dulu (daftar pendek, paling sering dipakai), lalu bank. Nama lengkap, tanpa logo. */
export const PLATFORMS: Platform[] = [
  e('DANA'),
  e('GoPay'),
  e('OVO'),
  e('ShopeePay'),
  e('LinkAja'),
  b('Bank Syariah Indonesia (BSI)', 'BSI'),
  b('Bank Central Asia (BCA)', 'BCA'),
  b('Bank Rakyat Indonesia (BRI)', 'BRI'),
  b('Bank Mandiri', 'Mandiri'),
  b('Bank Negara Indonesia (BNI)', 'BNI'),
  b('Bank Aceh Syariah', 'Bank Aceh'),
  b('Bank Tabungan Negara (BTN)', 'BTN'),
  b('Bank CIMB Niaga', 'CIMB Niaga'),
  b('Bank Danamon', 'Danamon'),
  b('Bank Permata', 'Permata'),
  b('Bank OCBC Indonesia', 'OCBC'),
  b('Bank Maybank Indonesia', 'Maybank'),
  b('Bank Panin', 'Panin'),
  b('Bank Mega', 'Mega'),
  b('Bank Sinarmas', 'Sinarmas'),
  b('Bank SMBC Indonesia (Jenius)', 'SMBC Indonesia'),
  b('Bank Muamalat', 'Muamalat'),
  b('BCA Syariah'),
  b('Bank Mega Syariah', 'Mega Syariah'),
  b('Bank Jago', 'Jago'),
  b('SeaBank'),
  b('blu by BCA Digital', 'blu'),
  b('Bank Neo Commerce', 'Neo Commerce'),
  b('Allo Bank'),
  b('Superbank'),
  b('Krom Bank', 'Krom'),
  b('Bank DKI'),
  b('Bank BJB', 'BJB'),
  b('Bank Jateng'),
  b('Bank Jatim'),
  b('Bank BPD DIY', 'BPD DIY'),
  b('Bank Sumut'),
  b('Bank Nagari'),
  b('Bank Riau Kepri Syariah', 'BRK Syariah'),
  b('Bank Sumsel Babel'),
  b('Bank Jambi'),
  b('Bank Bengkulu'),
  b('Bank Lampung'),
  b('Bank Kalbar'),
  b('Bank Kalteng'),
  b('Bank Kalsel'),
  b('Bank Kaltimtara'),
  b('Bank Sulselbar'),
  b('Bank SulutGo'),
  b('Bank Sulteng'),
  b('Bank Sultra'),
  b('Bank BPD Bali', 'BPD Bali'),
  b('Bank NTB Syariah'),
  b('Bank NTT'),
  b('Bank Maluku Malut'),
  b('Bank Papua'),
];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Cari platform: cocok di nama lengkap atau singkatan, tanpa peduli huruf besar. */
export function searchPlatforms(q: string, list: Platform[] = PLATFORMS): Platform[] {
  const n = norm(q);
  if (!n) return list;
  return list.filter((p) => norm(p.name).includes(n) || norm(p.short).includes(n));
}

/** Platform yang diketik sendiri (tidak ada di daftar). Jenisnya dianggap bank. */
export const customPlatform = (typed: string): Platform => {
  const t = typed.trim().slice(0, 40);
  return { name: t, short: t, kind: 'bank' };
};

/** Dompet kita adalah platform yang sama dengan milik pelanggan (BSI ke BSI, DANA ke DANA). */
export function samePlatform(wallet: Pick<Wallet, 'name'>, p: Platform) {
  const w = norm(wallet.name);
  const s = norm(p.short);
  // "Bank Syariah Indonesia (BSI)" → juga cocok dengan dompet bernama "Bank Syariah Indonesia".
  const base = norm(p.name.replace(/\([^)]*\)/g, ''));
  return w === s || w === norm(p.name) || w === base || w.split(/[^a-z0-9]+/).includes(s);
}

/** Admin otomatis dari tarif bertingkat. */
export function adminFor(nominal: number, kind: PlatformKind | undefined, t: AdminTariff = DEFAULT_TARIFF) {
  if (!(nominal > 0)) return 0;
  if (kind === 'ewallet' && nominal < t.smallMax) return t.small;
  return nominal < t.midMax ? t.mid : t.high;
}

/**
 * Biaya bank otomatis:
 *  - platform sama → 0;
 *  - bank kita → bank lain → 2.500 (batas BI-FAST);
 *  - pasangan lain (bank ↔ e-wallet) → biaya terakhir untuk pasangan yang sama (`remembered`), atau 0.
 * Tarik tunai: uang MASUK ke dompet kita, biasanya tanpa biaya → 0, kecuali pernah diisi untuk pasangan itu.
 */
export function defaultFee(kind: TrxKind, wallet: Pick<Wallet, 'name' | 'kind'>, p: Platform, remembered?: number) {
  if (samePlatform(wallet, p)) return 0;
  if (remembered !== undefined) return remembered;
  if (kind === 'transfer' && wallet.kind === 'bank' && p.kind === 'bank') return BIFAST_FEE;
  return 0;
}

/** Kunci "pasangan" untuk mengingat biaya terakhir: jenis + dompet kita + platform pelanggan. */
export const pairKey = (kind: TrxKind, walletId: string, p: Platform) => `${kind}:${walletId}:${norm(p.short)}`.slice(0, 80);

export type TrxInput = {
  kind: TrxKind;
  nominal: number;
  admin: number;
  /** true = admin dipotong dari nominal; false = ditambahkan di atas nominal. */
  cut: boolean;
  fee: number;
  walletId: string;
  /** Diskon atas admin (pengurang pendapatan); 0/undefined = tanpa diskon. */
  discount?: number;
};

/**
 * Pergerakan uang satu transaksi.
 *   Transfer, ditambah:  pelanggan bayar tunai nominal + admin, kita kirim nominal.
 *   Transfer, dipotong:  pelanggan bayar tunai nominal, kita kirim nominal − admin.
 *   Tarik,    ditambah:  pelanggan kirim nominal + admin ke dompet kita, terima tunai nominal.
 *   Tarik,    dipotong:  pelanggan kirim nominal, terima tunai nominal − admin.
 * Biaya bank selalu keluar dari dompet kita.
 */
export function trxMoney(t: TrxInput) {
  const discount = Math.max(0, Math.min(t.discount ?? 0, t.admin));
  const charged = t.admin - discount; // admin yang benar-benar dibayar pelanggan
  const customerPays = t.cut ? t.nominal : t.nominal + charged; // uang yang diserahkan pelanggan
  const customerGets = t.cut ? t.nominal - charged : t.nominal; // uang yang diterima pelanggan / penerima
  const cash = t.kind === 'transfer' ? customerPays : -customerGets;
  const wallet = t.kind === 'transfer' ? -(customerGets + t.fee) : customerPays - t.fee;
  return { customerPays, customerGets, cash, wallet, discount, charged, profit: charged - t.fee };
}

/**
 * Jurnal:  Laci tunai (±) · Dompet (±) · Pendapatan (K) admin · HPP (D) biaya bank.
 * Contoh transfer 500.000 + admin 5.000, biaya 2.500:
 *   Laci +505.000 · BSI −502.500 · revenue −5.000 · cogs +2.500  (jumlah 0).
 */
export function trxLines(t: TrxInput): Line[] {
  const m = trxMoney(t);
  return mergeLines([
    { acc: wacc(CASH_WALLET), amt: m.cash },
    { acc: wacc(t.walletId), amt: m.wallet },
    { acc: 'discount', amt: m.discount },
    { acc: 'revenue', amt: -t.admin },
    { acc: 'cogs', amt: t.fee },
  ]);
}

export function validateTrx(t: TrxInput, platform: Platform | null): string | null {
  if (!(t.nominal > 0)) return 'Isi nominal.';
  if (!t.walletId) return t.kind === 'transfer' ? 'Pilih dompet untuk transfer.' : 'Pilih dompet tempat uang masuk.';
  if (t.walletId === CASH_WALLET) return 'Pilih dompet bank atau e-wallet, bukan Laci tunai.';
  if (!platform) return t.kind === 'transfer' ? 'Pilih tujuan.' : 'Pilih asal uang pelanggan.';
  if (t.admin < 0 || t.fee < 0) return 'Angka tidak boleh minus.';
  if ((t.discount ?? 0) > t.admin) return 'Diskon tidak boleh lebih besar dari admin.';
  if (t.cut && t.admin >= t.nominal) return 'Admin yang dipotong harus lebih kecil dari nominal.';
  return null;
}

/**
 * Peringatan saldo tidak cukup (TIDAK memblokir: saldo di aplikasi bisa tertinggal dari m-banking).
 * Transfer: dompet kita yang berkurang. Tarik tunai: Laci tunai yang berkurang.
 */
export function shortage(t: TrxInput, wallet: Pick<Wallet, 'name' | 'balance'> | undefined, cash: Pick<Wallet, 'name' | 'balance'> | undefined) {
  const m = trxMoney(t);
  const w = t.kind === 'transfer' ? wallet : cash;
  const out = t.kind === 'transfer' ? -m.wallet : -m.cash;
  if (!w || !(t.nominal > 0) || out <= w.balance) return null;
  return { name: w.name, balance: w.balance };
}

/** Judul transaksi di daftar Penjualan: "Transfer 500.000 ke BCA" / "Tarik tunai 300.000 dari GoPay". */
export function trxTitle(kind: TrxKind, nominal: number, p: Pick<Platform, 'short'>) {
  const n = formatNumber(nominal);
  return kind === 'transfer' ? `Transfer ${n} ke ${p.short}` : `Tarik tunai ${n} dari ${p.short}`;
}

/** Baca tarif dari dokumen usaha; angka yang rusak/hilang memakai bawaan. */
export function readTariff(v: unknown): AdminTariff {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const pick = (k: keyof AdminTariff) => {
    const n = o[k];
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : DEFAULT_TARIFF[k];
  };
  return { small: pick('small'), smallMax: pick('smallMax'), mid: pick('mid'), midMax: pick('midMax'), high: pick('high') };
}
