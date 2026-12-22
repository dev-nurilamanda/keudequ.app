import { settledIn } from './bon.ts';
import type { Sale } from './ledger.ts';
import { findPlatform } from './platforms.ts';
import type { Journal, Wallet, WalletKind } from './wallets.ts';
import { CASH_WALLET, walletDeltas } from './wallets.ts';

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

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const named = (name: string | undefined, key: string) => !!name && squash(name).includes(key);
export const isWekios = (name?: string) => named(name, 'wekios');
export const isDigipos = (name?: string) => named(name, 'digipos');
const isBsi = (name: string) => findPlatform(name)?.short === 'BSI';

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
  cogsWekios: number;
  cogsDigipos: number;
  /** Semua sumber selain WeKios & Digipos. */
  cogsPhysical: number;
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
  /** null = dompetnya belum dibuat (beda dengan saldo 0). */
  bsi: number | null;
  wekios: number | null;
  digipos: number | null;
  ewallet: number | null;
  /** Laci + bank + e-wallet. Deposit server tidak ikut. */
  totalMoney: number;
  /** Dompet bersaldo yang tidak punya kolom di Sheet (bank selain BSI, server lain). */
  uncovered: string[];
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

  let cogsWekios = 0;
  let cogsDigipos = 0;
  let cogsPhysical = 0;
  for (const s of products)
    for (const i of s.items) {
      const c = (i.cost ?? 0) * i.qty;
      if (isWekios(i.source)) cogsWekios += c;
      else if (isDigipos(i.source)) cogsDigipos += c;
      else cogsPhysical += c;
    }
  const cost = cogsWekios + cogsDigipos + cogsPhysical;

  const bankFee = sum(services, (s) => s.trx?.fee ?? 0);
  const expense = expenseOn(journals, day) + bankFee;
  const nominal = (kind: 'transfer' | 'withdraw') => sum(services, (s) => (s.trx?.kind === kind ? s.trx.nominal : 0));

  const count = cashCountOn(journals, day);
  const drawerDiff = count?.diff ?? 0;
  const bal = (f: (w: RecapWallet) => boolean) => sum(wallets.filter(f), (w) => w.balance);
  const balOrNone = (f: (w: RecapWallet) => boolean) => (wallets.some(f) ? bal(f) : null);
  // Saldo laci sudah disesuaikan ke hitungan fisik; angka catatan = sebelum penyesuaian.
  const drawerCount = bal((w) => w.kind === 'cash');
  const server = (w: RecapWallet) => w.kind === 'server';
  const covered = (w: RecapWallet) =>
    w.kind === 'cash' || w.kind === 'ewallet' || (w.kind === 'bank' ? isBsi(w.name) : isWekios(w.name) || isDigipos(w.name));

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
    cogsWekios,
    cogsDigipos,
    cogsPhysical,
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
    bsi: balOrNone((w) => w.kind === 'bank' && isBsi(w.name)),
    wekios: balOrNone((w) => server(w) && isWekios(w.name)),
    digipos: balOrNone((w) => server(w) && isDigipos(w.name)),
    ewallet: balOrNone((w) => w.kind === 'ewallet'),
    totalMoney: bal((w) => !server(w)),
    uncovered: wallets.filter((w) => w.balance !== 0 && !covered(w)).map((w) => w.name),
  };
}

/** "2026-12-21" → "21/12/2026" (format tanggal Google Sheet berbahasa Indonesia). */
const sheetDate = (day: string) => day.split('-').reverse().join('/');

/** Dompet belum dibuat: ditulis jelas, bukan 0 (permintaan Nuril 22 Des). SUM di Sheet mengabaikan teks. */
const saldo = (n: number | null) => n ?? 'BELUM_ADA';

/** Urutan kolom = urutan di Sheet Nuril. JANGAN diubah: baris lama di Sheet ikut bergeser. */
const COLUMNS: [string, (r: Recap) => string | number][] = [
  ['Tanggal', (r) => sheetDate(r.day)],
  ['Penjualan_Tunai', (r) => r.saleCash],
  ['Penjualan_Bank', (r) => r.saleBank],
  ['Penjualan_Bon', (r) => r.saleDebt],
  ['Pelunasan_Bon', (r) => r.settled],
  ['HPP_WeKios', (r) => r.cogsWekios],
  ['HPP_Digipos', (r) => r.cogsDigipos],
  ['HPP_Fisik', (r) => r.cogsPhysical],
  ['Admin_Jasa', (r) => r.serviceRevenue],
  ['Nominal_Transfer', (r) => r.nominalTransfer],
  ['Nominal_TarikTunai', (r) => r.nominalWithdraw],
  ['Pengeluaran', (r) => r.expense],
  ['Laci_Catatan', (r) => r.drawerBook],
  ['Laci_Fisik', (r) => r.drawerCount],
  ['Selisih', (r) => r.drawerDiff],
  ['Saldo_BSI', (r) => saldo(r.bsi)],
  ['Saldo_WeKios', (r) => saldo(r.wekios)],
  ['Saldo_Digipos', (r) => saldo(r.digipos)],
  ['Saldo_Ewallet', (r) => saldo(r.ewallet)],
  ['Untung_Bersih', (r) => r.netProfit],
];

export const RECAP_HEADER = COLUMNS.map(([name]) => name);

/** Dua baris untuk ditempel ke Google Sheet: judul lalu data, dipisah TAB, angka polos. */
export const recapTsv = (r: Recap) => [RECAP_HEADER, COLUMNS.map(([, f]) => String(f(r)))].map((row) => row.join('\t')).join('\n');
