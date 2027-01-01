import type { Wallet, WalletKind } from './wallets.ts';

/**
 * Nomor akun (daftar disetujui Nuril 24 Des). Angka depan = jenis: 1 harta, 3 modal, 4 pendapatan, 5 HPP, 6 beban.
 * Nomor dompet disimpan di dokumen dompet dan tidak pernah berubah (dijaga rules): baris lama di Google Sheet memakainya.
 */
export const ACCOUNT_CODE = {
  receivable: 1501,
  /** Piutang lain: uang usaha yang dipinjamkan, bukan bon. */
  lent: 1502,
  /** Barang tanpa dompet Persediaan. */
  stock: 1600,
  equity: 3101,
  /** Untung bulan-bulan lalu; hanya muncul di ekspor pembukuan. */
  retained: 3102,
  drawing: 3201,
  sales: 4101,
  transfer: 4102,
  withdraw: 4103,
  /** Bunga bank dan cashback. */
  income: 4201,
  cogs: 5101,
  expense: 6101,
  cashdiff: 6201,
};

const GROUP: Record<WalletKind, number> = { cash: 1100, bank: 1200, ewallet: 1300, server: 1400, goods: 1600 };

/** Nomor kosong pertama di kelompok jenisnya. Dompet nonaktif tetap memegang nomornya. */
export function nextCode(kind: WalletKind, wallets: Pick<Wallet, 'code'>[]): number {
  const used = new Set(wallets.map((w) => w.code));
  let code = GROUP[kind] + 1;
  while (used.has(code)) code += 1;
  return code;
}

/** Lengkapi dompet yang belum bernomor, menurut urutan daftar. Yang sudah bernomor tidak disentuh. */
export function withCodes<T extends Pick<Wallet, 'kind' | 'code'>>(wallets: T[]): T[] {
  const out = [...wallets];
  out.forEach((w, i) => {
    if (w.code === undefined) out[i] = { ...w, code: nextCode(w.kind, out) };
  });
  return out;
}
