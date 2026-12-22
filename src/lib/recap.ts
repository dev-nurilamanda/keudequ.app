import { saleCost, type Sale } from './ledger.ts';
import type { Journal, Wallet, WalletKind } from './wallets.ts';
import { CASH_WALLET, walletDeltas } from './wallets.ts';

/**
 * Rekap tutup kios untuk layar Laporan (Nuril 21 Des). Salinan ke Google Sheet: lihat journalSheet.ts.
 *
 *   Untung bersih = penjualan produk + admin jasa − HPP − pengeluaran + selisih laci
 *
 * Nominal transfer/tarik tunai titipan pelanggan, bukan pendapatan. Pelunasan bon menambah uang,
 * bukan untung (sudah dihitung saat bon dibuat). Biaya bank diambil dari angka yang tercatat di
 * tiap transaksi, masuk Pengeluaran.
 */

export const KIND_ORDER: WalletKind[] = ['cash', 'server', 'ewallet', 'bank'];

export type RecapWallet = { id: string; name: string; kind: WalletKind; balance: number };

/** Dompet aktif, diurutkan Laci → Server → E-wallet → Bank, lalu urutan di tab Dompet. */
export function orderWallets<T extends Pick<Wallet, 'kind' | 'order' | 'active'>>(wallets: T[]): T[] {
  return wallets
    .filter((w) => w.active)
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.order - b.order);
}

/**
 * Saldo tiap dompet pada akhir hari usaha (`endMs`): saldo sekarang dikurangi semua mutasi
 * yang terjadi sesudahnya. Rekap kemarin tetap tepat walau disalin besok siang.
 */
export function balancesAt(wallets: Wallet[], journalsSince: Journal[], endMs: number): RecapWallet[] {
  const after: Record<string, number> = {};
  for (const j of journalsSince) {
    if (j.at < endMs) continue;
    for (const [id, amt] of Object.entries(walletDeltas(j.lines))) after[id] = (after[id] ?? 0) + amt;
  }
  return orderWallets(wallets).map((w) => ({ id: w.id, name: w.name, kind: w.kind, balance: w.balance - (after[w.id] ?? 0) }));
}

/**
 * Pengeluaran satu hari usaha: akun `expense:*` (pembatalan otomatis mengurangi) dan `fee`
 * (biaya admin Pindah saldo) — sama dengan tab Pengeluaran.
 */
export function expenseOn(journals: Journal[], day: string) {
  let sum = 0;
  for (const j of journals) {
    if (j.day !== day) continue;
    for (const l of j.lines) if (l.acc === 'fee' || l.acc.startsWith('expense:')) sum += l.amt;
  }
  return sum;
}

/** Hitungan fisik laci hari itu. `diff` = jumlah semua selisih (boleh dihitung ulang). null = belum dihitung. */
export function cashCountOn(journals: Journal[], day: string): { diff: number } | null {
  const counts = journals.filter((j) => j.day === day && j.meta?.act === 'count');
  if (!counts.length) return null;
  return { diff: counts.reduce((s, j) => s + (walletDeltas(j.lines)[CASH_WALLET] ?? 0), 0) };
}

export type Recap = {
  day: string;
  count: number;
  saleDebt: number;
  productRevenue: number;
  /** Admin transfer + tarik tunai (sesudah diskon). */
  serviceRevenue: number;
  revenue: number;
  cost: number;
  /** Biaya bank yang tercatat di transfer/tarik tunai hari itu (sudah termasuk `expense`). */
  bankFee: number;
  expense: number;
  /** Laci sudah dihitung fisik? Belum → selisih 0 dan jurnal belum boleh disalin. */
  counted: boolean;
  drawerBook: number;
  drawerCount: number;
  drawerDiff: number;
  netProfit: number;
  wallets: RecapWallet[];
  /** Laci + bank + e-wallet. Deposit server tidak ikut. */
  totalMoney: number;
};

type RecapSale = Pick<Sale, 'items' | 'total' | 'paymentMethod' | 'voided' | 'trx'>;

export function buildRecap(day: string, sales: RecapSale[], journals: Journal[], wallets: RecapWallet[]): Recap {
  const ok = sales.filter((s) => !s.voided);
  const products = ok.filter((s) => !s.trx);
  const services = ok.filter((s) => s.trx);
  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((a, x) => a + f(x), 0);

  const saleDebt = sum(products, (s) => (s.paymentMethod === 'debt' ? s.total : 0));
  const productRevenue = sum(products, (s) => s.total);
  const serviceRevenue = sum(services, (s) => s.total);

  const cost = sum(products, saleCost);

  const bankFee = sum(services, (s) => s.trx?.fee ?? 0);
  const expense = expenseOn(journals, day) + bankFee;

  const count = cashCountOn(journals, day);
  const drawerDiff = count?.diff ?? 0;
  const bal = (f: (w: RecapWallet) => boolean) => sum(wallets.filter(f), (w) => w.balance);
  // Saldo laci sudah disesuaikan ke hitungan fisik; angka catatan = sebelum penyesuaian.
  const drawerCount = bal((w) => w.kind === 'cash');

  return {
    day,
    count: ok.length,
    saleDebt,
    productRevenue,
    serviceRevenue,
    revenue: productRevenue + serviceRevenue,
    cost,
    bankFee,
    expense,
    counted: count !== null,
    drawerBook: drawerCount - drawerDiff,
    drawerCount,
    drawerDiff,
    netProfit: productRevenue + serviceRevenue - cost - expense + drawerDiff,
    wallets,
    totalMoney: bal((w) => w.kind !== 'server'),
  };
}
