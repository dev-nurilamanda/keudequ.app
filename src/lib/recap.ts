import { settledIn } from './bon.ts';
import type { Sale } from './ledger.ts';
import { findPlatform, platformKey } from './platforms.ts';
import type { Journal, Wallet, WalletKind } from './wallets.ts';
import { CASH_WALLET, isSource, walletDeltas } from './wallets.ts';

/**
 * Rekap tutup kios (format Nuril 21 Des): satu hari usaha → satu baris di Google Sheet.
 *
 *   Untung bersih = penjualan produk + admin jasa − HPP − pengeluaran + selisih laci
 *
 * Nominal transfer/tarik tunai titipan pelanggan, bukan pendapatan. Pelunasan bon menambah uang,
 * bukan untung (sudah dihitung saat bon dibuat). Biaya bank diambil dari angka yang tercatat di
 * tiap transaksi, masuk Pengeluaran.
 */

export const KIND_ORDER: WalletKind[] = ['cash', 'server', 'ewallet', 'bank'];

/** `source` = modal barang yang terjual dipotong dari dompet ini. */
export type RecapWallet = { id: string; name: string; kind: WalletKind; balance: number; source: boolean };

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
  return orderWallets(wallets).map((w) => ({ id: w.id, name: w.name, kind: w.kind, balance: w.balance - (after[w.id] ?? 0), source: isSource(w) }));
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
  saleCash: number;
  /** Dibayar non-tunai: bank atau e-wallet. */
  saleBank: number;
  saleDebt: number;
  productRevenue: number;
  /** Admin transfer + tarik tunai (sesudah diskon). */
  serviceRevenue: number;
  revenue: number;
  settled: number;
  /** Modal terjual per dompet sumber (id dompet → rupiah). */
  cogsBy: Record<string, number>;
  /** Modal dari luar dompet: barang fisik, grosir, atau sumber yang dompetnya belum dibuat. */
  cogsOther: number;
  cost: number;
  nominalTransfer: number;
  nominalWithdraw: number;
  /** Biaya bank yang tercatat di transfer/tarik tunai hari itu (sudah termasuk `expense`). */
  bankFee: number;
  expense: number;
  /** Laci sudah dihitung fisik? Belum → selisih 0 dan rekap belum boleh disalin. */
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

  const saleCash = sum(products, (s) => (s.paymentMethod === 'cash' ? s.total : 0));
  const saleDebt = sum(products, (s) => (s.paymentMethod === 'debt' ? s.total : 0));
  const productRevenue = sum(products, (s) => s.total);
  const serviceRevenue = sum(services, (s) => s.total);

  // Dompet sumber dikenali dari daftar dompet pemilik, bukan dari nama tertentu di kode.
  const sourceId = new Map(wallets.filter((w) => w.source).map((w) => [platformKey(w.name), w.id]));
  const cogsBy: Record<string, number> = {};
  let cogsOther = 0;
  for (const s of products)
    for (const i of s.items) {
      const c = (i.cost ?? 0) * i.qty;
      const id = i.source ? sourceId.get(platformKey(i.source)) : undefined;
      if (id) cogsBy[id] = (cogsBy[id] ?? 0) + c;
      else cogsOther += c;
    }
  const cost = Object.values(cogsBy).reduce((x, y) => x + y, cogsOther);

  const bankFee = sum(services, (s) => s.trx?.fee ?? 0);
  const expense = expenseOn(journals, day) + bankFee;
  const nominal = (kind: 'transfer' | 'withdraw') => sum(services, (s) => (s.trx?.kind === kind ? s.trx.nominal : 0));

  const count = cashCountOn(journals, day);
  const drawerDiff = count?.diff ?? 0;
  const bal = (f: (w: RecapWallet) => boolean) => sum(wallets.filter(f), (w) => w.balance);
  // Saldo laci sudah disesuaikan ke hitungan fisik; angka catatan = sebelum penyesuaian.
  const drawerCount = bal((w) => w.kind === 'cash');

  return {
    day,
    count: ok.length,
    saleCash,
    saleBank: productRevenue - saleCash - saleDebt,
    saleDebt,
    productRevenue,
    serviceRevenue,
    revenue: productRevenue + serviceRevenue,
    settled: sum(journals.filter((j) => j.day === day), settledIn),
    cogsBy,
    cogsOther,
    cost,
    nominalTransfer: nominal('transfer'),
    nominalWithdraw: nominal('withdraw'),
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

/** "2026-12-21" → "21/12/2026" (format tanggal Google Sheet berbahasa Indonesia). */
const sheetDate = (day: string) => day.split('-').reverse().join('/');

/** Nama dompet sebagai nama kolom: "Bank Syariah Indonesia (BSI)" → "BSI", "Agen Pulsa" → "Agen_Pulsa". */
const colName = (name: string) => (findPlatform(name)?.short ?? name).trim().replace(/\s+/g, '_');

/** Urutan saldo di Sheet: bank, server, e-wallet (laci punya kolom sendiri). */
const SHEET_KINDS: WalletKind[] = ['bank', 'server', 'ewallet'];

/**
 * Kolom rekap. Kolom HPP_… dan Saldo_… mengikuti dompet yang DIBUAT pemilik (Nuril 22 Des: nama WeKios &
 * Digipos dulu terkunci di kode). Dompet yang tidak ada = tidak ada kolomnya.
 */
function columns(r: Recap): [string, string | number][] {
  const inSheet = SHEET_KINDS.flatMap((k) => r.wallets.filter((w) => w.kind === k));
  return [
    ['Tanggal', sheetDate(r.day)],
    ['Penjualan_Tunai', r.saleCash],
    ['Penjualan_Bank', r.saleBank],
    ['Penjualan_Bon', r.saleDebt],
    ['Pelunasan_Bon', r.settled],
    ...inSheet.filter((w) => w.source).map((w): [string, number] => [`HPP_${colName(w.name)}`, r.cogsBy[w.id] ?? 0]),
    ['HPP_Lainnya', r.cogsOther],
    ['Admin_Jasa', r.serviceRevenue],
    ['Nominal_Transfer', r.nominalTransfer],
    ['Nominal_TarikTunai', r.nominalWithdraw],
    ['Pengeluaran', r.expense],
    ['Laci_Catatan', r.drawerBook],
    ['Laci_Fisik', r.drawerCount],
    ['Selisih', r.drawerDiff],
    ...inSheet.map((w): [string, number] => [`Saldo_${colName(w.name)}`, w.balance]),
    ['Untung_Bersih', r.netProfit],
  ];
}

export const recapHeader = (r: Recap) => columns(r).map(([name]) => name);

/** Dua baris untuk ditempel ke Google Sheet: judul lalu data, dipisah TAB, angka polos. */
export const recapTsv = (r: Recap) => [recapHeader(r), columns(r).map(([, v]) => String(v))].map((row) => row.join('\t')).join('\n');
