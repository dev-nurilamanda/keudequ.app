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
import { QRIS, norm, type Platform, type PlatformKind } from './platforms.ts';
import { CASH_WALLET, mergeLines, wacc, type Line, type Wallet } from './wallets.ts';

// Daftar bank & e-wallet pindah ke platforms.ts (satu sumber nama resmi); diekspor ulang untuk kode lama.
export { PLATFORMS, customPlatform, findPlatform, searchPlatforms } from './platforms.ts';
export type { Platform, PlatformKind } from './platforms.ts';

export type TrxKind = 'transfer' | 'withdraw';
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
 *  - QRIS → 0, atau biaya terakhir;
 *  - bank kita → bank lain → 2.500 (batas BI-FAST);
 *  - pasangan lain (bank ↔ e-wallet) → biaya terakhir untuk pasangan yang sama (`remembered`), atau 0.
 * Tarik tunai: uang MASUK ke dompet kita, biasanya tanpa biaya → 0, kecuali pernah diisi untuk pasangan itu.
 */
export function defaultFee(kind: TrxKind, wallet: Pick<Wallet, 'name' | 'kind'>, p: Platform, remembered?: number) {
  if (samePlatform(wallet, p)) return 0;
  if (remembered !== undefined) return remembered;
  if (p.name === QRIS.name) return 0; // yang membayar QRIS tidak dipungut biaya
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
  /** Cashback yang langsung cair ke dompet pengirim. Hanya transfer; masuk pendapatan transfer itu. */
  cashback?: number;
  /** Transfer yang dibayar nanti: nama yang berutang. undefined = dibayar tunai. Tarik tunai tidak punya utang. */
  debtor?: string;
  /** Admin dibayar terpisah: dompet yang menerima adminnya (Laci tunai atau dompet lain). `cut` diabaikan. */
  adminTo?: string;
};

/** Admin tidak ikut nominal: yang diserahkan dan diterima pelanggan sama-sama pas, admin dibayar sendiri. */
export const isApart = (t: Pick<TrxInput, 'adminTo'>) => !!t.adminTo;

/** Pelanggan belum membayar: tagihannya jadi piutang, Laci tunai tidak berubah. */
export const isOwed = (t: Pick<TrxInput, 'kind' | 'debtor'>) => t.kind === 'transfer' && t.debtor !== undefined;

/**
 * Pergerakan uang satu transaksi.
 *   Transfer, ditambah:  pelanggan bayar tunai nominal + admin, kita kirim nominal.
 *   Transfer, dipotong:  pelanggan bayar tunai nominal, kita kirim nominal − admin.
 *   Transfer, terpisah:  pelanggan bayar tunai nominal, kita kirim nominal, admin masuk ke `adminTo`.
 *     Diutang + terpisah: yang jadi bon hanya nominalnya, adminnya sudah diterima.
 *   Tarik,    ditambah:  pelanggan kirim nominal + admin ke dompet kita, terima tunai nominal.
 *   Tarik,    dipotong:  pelanggan kirim nominal, terima tunai nominal − admin.
 *   Tarik,    terpisah:  pelanggan kirim nominal, terima tunai nominal, admin masuk ke `adminTo` (Nuril 25 Des).
 * Biaya bank selalu keluar dari dompet kita; cashback masuk ke dompet yang sama.
 */
export function trxMoney(t: TrxInput) {
  const discount = Math.max(0, Math.min(t.discount ?? 0, t.admin));
  const charged = t.admin - discount; // admin yang benar-benar dibayar pelanggan
  const apart = isApart(t);
  const customerPays = t.cut || apart ? t.nominal : t.nominal + charged; // uang yang diserahkan pelanggan (di luar admin terpisah)
  const customerGets = t.cut && !apart ? t.nominal - charged : t.nominal; // uang yang diterima pelanggan / penerima
  const adminCash = apart && t.adminTo === CASH_WALLET ? charged : 0;
  const cash = t.kind === 'transfer' ? customerPays : adminCash - customerGets; // transfer: tanpa admin terpisah, karena bisa jadi bon
  const cashback = t.kind === 'transfer' ? (t.cashback ?? 0) : 0;
  const wallet = t.kind === 'transfer' ? cashback - (customerGets + t.fee) : customerPays - t.fee;
  const income = charged + cashback;
  return { customerPays, customerGets, cash, wallet, discount, charged, cashback, income, profit: income - t.fee };
}

/**
 * Jurnal:  Laci tunai (±) · Dompet (±) · Pendapatan (K) admin · HPP (D) biaya bank.
 * Contoh transfer 500.000 + admin 5.000, biaya 2.500:
 *   Laci +505.000 · BSI −502.500 · revenue −5.000 · cogs +2.500  (jumlah 0).
 * Dibayar nanti: Piutang +505.000 menggantikan Laci.
 */
export function trxLines(t: TrxInput): Line[] {
  const m = trxMoney(t);
  return mergeLines([
    { acc: isOwed(t) ? 'receivable' : wacc(CASH_WALLET), amt: t.kind === 'transfer' ? m.customerPays : -m.customerGets },
    { acc: wacc(t.walletId), amt: m.wallet },
    { acc: wacc(t.adminTo ?? CASH_WALLET), amt: isApart(t) ? m.charged : 0 },
    { acc: 'discount', amt: m.discount },
    { acc: 'revenue', amt: -(t.admin + m.cashback) },
    { acc: 'cogs', amt: t.fee },
  ]);
}

export function validateTrx(t: TrxInput, platform: Platform | null): string | null {
  if (!(t.nominal > 0)) return 'Isi nominal.';
  if (!t.walletId) return t.kind === 'transfer' ? 'Pilih dompet untuk transfer.' : 'Pilih dompet tempat uang masuk.';
  if (t.walletId === CASH_WALLET) return 'Pilih dompet bank atau e-wallet, bukan Laci tunai.';
  if (!platform) return t.kind === 'transfer' ? 'Pilih tujuan.' : 'Pilih asal uang pelanggan.';
  if (isOwed(t) && !t.debtor?.trim()) return 'Tulis nama yang berutang.';
  if (t.admin < 0 || t.fee < 0) return 'Angka tidak boleh minus.';
  if ((t.cashback ?? 0) < 0 || (t.cashback ?? 0) >= t.nominal) return 'Cashback harus lebih kecil dari nominal.';
  if ((t.discount ?? 0) > t.admin) return 'Diskon tidak boleh lebih besar dari admin.';
  if (t.cut && !isApart(t) && t.admin >= t.nominal) return 'Admin yang dipotong harus lebih kecil dari nominal.';
  return null;
}

/**
 * Peringatan saldo tidak cukup (TIDAK memblokir: saldo di aplikasi bisa tertinggal dari m-banking).
 * Transfer: dompet kita yang berkurang. Tarik tunai: Laci tunai yang berkurang.
 */
export function shortage(t: TrxInput, wallet: Pick<Wallet, 'name' | 'balance'> | undefined, cash: Pick<Wallet, 'name' | 'balance'> | undefined) {
  const m = trxMoney(t);
  const w = t.kind === 'transfer' ? wallet : cash;
  const out = t.kind === 'transfer' ? m.cashback - m.wallet : -m.cash; // cashback baru datang sesudahnya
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
