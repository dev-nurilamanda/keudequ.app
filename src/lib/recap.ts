import { owedOf, saleCost, type Sale } from './ledger.ts';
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

export const KIND_ORDER: WalletKind[] = ['cash', 'server', 'ewallet', 'bank', 'goods'];

/** Uang yang bisa dipakai apa saja; deposit server hanya untuk jualan pulsa, barang harus laku dulu. */
export const isMoney = (k: WalletKind) => k !== 'server' && k !== 'goods';

export type RecapWallet = { id: string; name: string; kind: WalletKind; balance: number };

/** Dompet aktif, diurutkan Laci → Server → E-wallet → Bank → Barang, lalu urutan di tab Dompet. */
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
  const then = wallets.map((w) => ({ ...w, balance: w.balance - (after[w.id] ?? 0) }));
  // Dompet yang kini nonaktif tetap ikut bila hari itu masih berisi uang; kalau tidak, total hari lama berkurang.
  return orderWallets(then.map((w) => ({ ...w, active: w.active || w.balance !== 0 }))).map(({ id, name, kind, balance }) => ({ id, name, kind, balance }));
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

/**
 * Hitungan fisik laci hari itu; null = belum dihitung.
 * `diff` = jumlah semua selisih (boleh dihitung ulang), `after` = uang keluar-masuk laci sesudah hitungan terakhir.
 */
export function cashCountOn(journals: Journal[], day: string): { diff: number; after: number } | null {
  const today = journals.filter((j) => j.day === day);
  const counts = today.filter((j) => j.meta?.act === 'count');
  if (!counts.length) return null;
  const last = Math.max(...counts.map((j) => j.at));
  const cash = (list: Journal[]) => list.reduce((s, j) => s + (walletDeltas(j.lines)[CASH_WALLET] ?? 0), 0);
  return { diff: cash(counts), after: cash(today.filter((j) => j.at > last && j.meta?.act !== 'count')) };
}

/**
 * Yang mengubah untung kotor menjadi untung bersih, per hari: − pengeluaran + selisih laci.
 * Biaya bank transfer tidak di sini: sudah dipotong dari untung tiap transaksi.
 */
export function netAdjustments(journals: Journal[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const j of journals) {
    let amt = j.meta?.act === 'count' ? (walletDeltas(j.lines)[CASH_WALLET] ?? 0) : 0;
    for (const l of j.lines) if (l.acc === 'fee' || l.acc.startsWith('expense:')) amt -= l.amt;
    if (amt) out.set(j.day, (out.get(j.day) ?? 0) + amt);
  }
  return out;
}

export type HistoryDay = { day: string; total: number; count: number; profit: number; voided: number };

/**
 * Riwayat dengan untung BERSIH, terbaru dulu, sama dengan angka Laporan tiap hari.
 * Hari tanpa penjualan tapi ada pengeluaran tetap muncul supaya totalnya bisa ditelusuri.
 */
export function netHistory(days: HistoryDay[], journals: Journal[], from: string): HistoryDay[] {
  const adj = netAdjustments(journals);
  const rows = days.map((d) => ({ ...d, profit: d.profit + (adj.get(d.day) ?? 0) }));
  for (const [day, profit] of adj) if (day >= from && !days.some((d) => d.day === day)) rows.push({ day, total: 0, count: 0, profit, voided: 0 });
  return rows.sort((a, b) => (a.day < b.day ? 1 : -1));
}

/** Uang pemilik satu hari: modal masuk & ambil pribadi, dari akun jurnalnya. */
export function ownerOn(journals: Journal[], day: string) {
  let capital = 0;
  let drawn = 0;
  for (const j of journals) {
    if (j.day !== day) continue;
    for (const l of j.lines) {
      if (l.acc === 'equity') capital -= l.amt;
      if (l.acc === 'drawing') drawn += l.amt;
    }
  }
  return { capital, drawn };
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
  /** Laci menurut catatan pada saat dihitung (belum dihitung → pada akhir hari). */
  drawerBook: number;
  /** Hasil hitungan fisik terakhir; tidak berubah oleh transaksi sesudahnya. */
  drawerCount: number;
  /** Uang keluar-masuk laci sesudah hitungan terakhir. */
  drawerAfter: number;
  /** Saldo laci di catatan pada akhir hari (= hitungan + sesudahnya). */
  drawerBalance: number;
  drawerDiff: number;
  netProfit: number;
  /** Uang pribadi pemilik yang masuk hari itu (saldo awal + tambah modal). Tidak mengubah untung. */
  capital: number;
  /** Ambil pribadi (prive) hari itu. Tidak mengubah untung. */
  drawn: number;
  wallets: RecapWallet[];
  /** Laci + bank + e-wallet. Deposit server dan barang tidak ikut. */
  totalMoney: number;
};

/**
 * Total harta kios = semua dompet (uang + deposit + barang) + piutang (Nuril 24 Des).
 * Selalu sama dengan modal masuk + untung − ambil pribadi, selama semua modal barang punya dompet.
 */
export const totalAssets = (wallets: Pick<RecapWallet, 'balance'>[], receivable: number) => wallets.reduce((s, w) => s + w.balance, receivable);

type RecapSale = Pick<Sale, 'items' | 'total' | 'paymentMethod' | 'voided' | 'trx'>;

export function buildRecap(day: string, sales: RecapSale[], journals: Journal[], wallets: RecapWallet[]): Recap {
  const ok = sales.filter((s) => !s.voided);
  const products = ok.filter((s) => !s.trx);
  const services = ok.filter((s) => s.trx);
  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((a, x) => a + f(x), 0);

  const saleDebt = sum(ok, (s) => (s.paymentMethod === 'debt' ? owedOf(s) : 0));
  const productRevenue = sum(products, (s) => s.total);
  const serviceRevenue = sum(services, (s) => s.total);

  const cost = sum(products, saleCost);

  const bankFee = sum(services, (s) => s.trx?.fee ?? 0);
  const expense = expenseOn(journals, day) + bankFee;

  const count = cashCountOn(journals, day);
  const drawerDiff = count?.diff ?? 0;
  const bal = (f: (w: RecapWallet) => boolean) => sum(wallets.filter(f), (w) => w.balance);
  // Saldo laci sudah disesuaikan ke hitungan fisik; angka catatan = sebelum penyesuaian.
  const drawerBalance = bal((w) => w.kind === 'cash');
  const drawerAfter = count?.after ?? 0;
  const drawerCount = drawerBalance - drawerAfter;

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
    drawerAfter,
    drawerBalance,
    drawerDiff,
    netProfit: productRevenue + serviceRevenue - cost - expense + drawerDiff,
    ...ownerOn(journals, day),
    wallets,
    totalMoney: bal((w) => isMoney(w.kind)),
  };
}
