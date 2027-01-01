import { lateOn, type Late } from './closing.ts';
import { incomeOn } from './income.ts';
import { owedOf, saleCost, type Sale } from './ledger.ts';
import type { Journal, Wallet, WalletKind } from './wallets.ts';
import { CASH_WALLET, walletDeltas } from './wallets.ts';

/**
 * Rekap tutup kios untuk layar Laporan (Nuril 21 Des). Salinan ke Google Sheet: lihat journalSheet.ts.
 *
 *   Untung bersih = penjualan produk + admin jasa − HPP − pengeluaran + selisih laci + pendapatan lain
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
 * Saldo tiap dompet pada akhir hari (`endMs`): saldo sekarang dikurangi semua mutasi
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
 * Pengeluaran satu hari: akun `expense:*` (pembatalan otomatis mengurangi) dan `fee`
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
export function cashCountOn(journals: Journal[], day: string): { diff: number; after: number; at: number } | null {
  const today = journals.filter((j) => j.day === day);
  const counts = today.filter((j) => j.meta?.act === 'count');
  if (!counts.length) return null;
  const last = Math.max(...counts.map((j) => j.at));
  const cash = (list: Journal[]) => list.reduce((s, j) => s + (walletDeltas(j.lines)[CASH_WALLET] ?? 0), 0);
  return { at: last, diff: cash(counts), after: cash(today.filter((j) => j.at > last && j.meta?.act !== 'count')) };
}

/**
 * Uang keluar-masuk laci satu hari, tanpa selisih hitungan. `end` = saldo laci akhir hari.
 * Selalu: start + in − out + selisih = end.
 */
export function drawerFlow(journals: Journal[], day: string, end: number) {
  let into = 0;
  let out = 0;
  let diff = 0;
  for (const j of journals) {
    if (j.day !== day) continue;
    const amt = walletDeltas(j.lines)[CASH_WALLET] ?? 0;
    if (j.meta?.act === 'count') diff += amt;
    else if (amt > 0) into += amt;
    else out -= amt;
  }
  return { start: end - into + out - diff, in: into, out };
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

/** Tiap Ambil pribadi satu hari, terbaru dulu. */
export const drawingsOn = (journals: Journal[], day: string) =>
  journals
    .filter((j) => j.day === day && j.lines.some((l) => l.acc === 'drawing'))
    .map((j) => ({ id: j.id, at: j.at, note: j.note, amount: j.lines.reduce((s, l) => (l.acc === 'drawing' ? s + l.amt : s), 0) }))
    .sort((a, b) => b.at - a.at);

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
  /** Laci sudah dihitung fisik hari itu? Belum → selisih 0; jurnal tetap boleh disalin. */
  counted: boolean;
  /** Waktu hitungan terakhir. */
  countedAt: number | null;
  /** Laci menurut catatan pada saat dihitung (belum dihitung → pada akhir hari). */
  drawerBook: number;
  /** Hasil hitungan fisik terakhir; tidak berubah oleh transaksi sesudahnya. */
  drawerCount: number;
  /** Uang keluar-masuk laci sesudah hitungan terakhir. */
  drawerAfter: number;
  /** Saldo laci di catatan pada akhir hari (= hitungan + sesudahnya). */
  drawerBalance: number;
  drawerDiff: number;
  /** Bunga dan cashback di luar transaksi (income.ts). */
  income: number;
  netProfit: number;
  /** Batal/pulih penjualan hari lain yang masuk hari itu; sudah termasuk di pendapatan, HPP, dan biaya bank. */
  late: Late[];
  lateNet: number;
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
  const late = lateOn(journals, day);
  const lateProducts = late.filter((l) => l.kind === 'product');
  const lateServices = late.filter((l) => l.kind !== 'product');
  const productRevenue = sum(products, (s) => s.total) + sum(lateProducts, (l) => l.revenue);
  const serviceRevenue = sum(services, (s) => s.total) + sum(lateServices, (l) => l.revenue);

  const cost = sum(products, saleCost) + sum(lateProducts, (l) => l.cost);

  const bankFee = sum(services, (s) => s.trx?.fee ?? 0) + sum(lateServices, (l) => l.cost);
  const expense = expenseOn(journals, day) + bankFee;

  const income = incomeOn(journals, day);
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
    countedAt: count?.at ?? null,
    drawerBook: drawerCount - drawerDiff,
    drawerCount,
    drawerAfter,
    drawerBalance,
    drawerDiff,
    income,
    netProfit: productRevenue + serviceRevenue - cost - expense + drawerDiff + income,
    late,
    lateNet: sum(late, (l) => l.revenue - l.cost),
    ...ownerOn(journals, day),
    wallets,
    totalMoney: bal((w) => isMoney(w.kind)),
  };
}
