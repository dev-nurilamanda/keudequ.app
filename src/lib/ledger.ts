/**
 * Hitungan buku penjualan yang murni (tanpa Firebase) — mudah diuji.
 */
import type { ProductType } from './products';

/** cash/account/debt = sekarang; transfer/qris = data lama sebelum akun pembayaran. */
export type PaymentMethod = 'cash' | 'account' | 'debt' | 'transfer' | 'qris';

/** Tempat uang masuk selain tunai: bank, e-wallet (BSI, DANA, GoPay, …). */
export type PaymentAccount = { id: string; name: string };

export type Payment =
  | { kind: 'cash' }
  | { kind: 'account'; account: PaymentAccount }
  | { kind: 'debt'; debtor: string };

export type SaleItem = {
  productId: string;
  name: string;
  type: ProductType;
  price: number;
  cost?: number;
  qty: number;
  source?: string;
};

export type Sale = {
  id: string;
  items: SaleItem[];
  /** Yang dibayar pelanggan (bersih, sesudah diskon). */
  total: number;
  profit: number;
  /** Diskon (pengurang pendapatan); harga penuh = total + discount. */
  discount?: number;
  paymentMethod: PaymentMethod;
  accountId?: string;
  accountName?: string;
  debtor?: string;
  note?: string;
  paid: number;
  change: number;
  clientCreatedAt: number;
  day: string;
  negativeStock: string[];
  voided: boolean;
  /** Ada = transaksi Transfer / Tarik tunai (jasa agen): total = admin, profit = admin − biaya bank. */
  trx?: SaleTrx;
  /** Baris jurnal double entry penjualan ini (sejak Dompet); batal = jurnal kebalikannya. */
  journal?: { acc: string; amt: number }[];
  /** true = belum diterima server. */
  pending: boolean;
};

export type SaleTrx = {
  kind: 'transfer' | 'withdraw';
  nominal: number;
  admin: number;
  /** true = admin dipotong dari nominal. */
  cut: boolean;
  /** Admin dibayar terpisah: dompet penerimanya. */
  adminTo?: string;
  adminToName?: string;
  fee: number;
  /** Diskon atas admin. */
  discount?: number;
  walletId: string;
  walletName: string;
  /** Nama lengkap platform pelanggan (BCA, GoPay, …) — hanya keterangan. */
  platform: string;
  /** Kunci pasangan untuk mengingat biaya bank terakhir. */
  pair: string;
};

type SaleLike = Pick<Sale, 'items' | 'total' | 'profit' | 'paymentMethod' | 'voided'> &
  Partial<Pick<Sale, 'accountId' | 'accountName' | 'debtor' | 'trx'>>;

/** Modal satu transaksi; baris lama tanpa modal tidak dihitung. */
export const saleCost = (s: Pick<Sale, 'items'>) =>
  s.items.reduce((sum, i) => (i.cost === undefined ? sum : sum + i.cost * i.qty), 0);

/**
 * Yang harus dibayar pelanggan = nilai bonnya bila utang. Penjualan biasa: total.
 * Transfer: `total` hanya admin (pendapatan), sedangkan talangannya juga ditagih.
 * Admin terpisah sudah dibayar sendiri, jadi tidak ikut bon.
 */
export const owedOf = (s: Pick<Sale, 'total'> & Partial<Pick<Sale, 'trx'>>) =>
  s.trx?.kind === 'transfer' ? s.trx.nominal + (s.trx.cut || s.trx.adminTo ? 0 : s.total) : s.total;

/** Kunci di dailySummary.byMethod. Akun pakai ID (nama boleh diganti, ID tetap). */
export function methodKey(s: Pick<SaleLike, 'paymentMethod' | 'accountId'>) {
  return s.paymentMethod === 'account' ? `acc_${s.accountId ?? 'lain'}` : s.paymentMethod;
}

export function paymentLabel(s: Pick<SaleLike, 'paymentMethod' | 'accountName' | 'debtor'>) {
  switch (s.paymentMethod) {
    case 'cash':
      return 'Tunai';
    case 'account':
      return s.accountName || 'Transfer';
    case 'debt':
      return s.debtor ? `Utang, ${s.debtor}` : 'Utang';
    case 'transfer':
      return 'Transfer';
    case 'qris':
      return 'QRIS';
  }
}

/** "Telkomsel 10rb ×2" atau "Casing, Tempered glass +1". */
export function saleTitle(items: Pick<SaleItem, 'name' | 'qty'>[]) {
  if (items.length === 0) return 'Penjualan';
  if (items.length === 1) return items[0].name + (items[0].qty > 1 ? ` ×${items[0].qty}` : '');
  const rest = items.length - 2;
  return `${items[0].name}, ${items[1].name}${rest > 0 ? ` +${rest}` : ''}`;
}

/** Ringkasan kartu hitam. Transaksi batal tetap tampil di daftar, tapi tidak dihitung. */
export function summarize(sales: SaleLike[]) {
  const ok = sales.filter((s) => !s.voided);
  const revenue = ok.reduce((a, s) => a + s.total, 0);
  const profit = ok.reduce((a, s) => a + s.profit, 0);
  return {
    count: ok.length,
    revenue,
    profit,
    cost: ok.reduce((a, s) => a + saleCost(s), 0),
    debt: ok.reduce((a, s) => a + (s.paymentMethod === 'debt' ? owedOf(s) : 0), 0),
  };
}

/** "2 transaksi" / "0 transaksi · 1 dibatalkan" — transaksi batal tetap disebut sebagai jejak. */
export function countText(count: number, voided: number) {
  return `${count} transaksi${voided > 0 ? ` · ${voided} dibatalkan` : ''}`;
}

/** Produk paling laku (berdasarkan jumlah terjual sepanjang waktu). */
export function topSellers<T extends { sold?: number }>(products: T[], n = 5): T[] {
  return products
    .filter((p) => (p.sold ?? 0) > 0)
    .sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0))
    .slice(0, n);
}

/** Validasi pembayaran sebelum simpan. */
export function validatePayment(p: Payment | null): string | null {
  if (!p) return 'Pilih cara bayar.';
  if (p.kind === 'debt' && !p.debtor.trim()) return 'Tulis nama yang berutang.';
  return null;
}
