import type { Journal, Wallet, WalletKind } from './wallets.ts';
import { walletDeltas } from './wallets.ts';

/**
 * Rekap tutup kios (permintaan Nuril 21 Des): satu hari usaha → satu baris di Google Sheet.
 * Urutan: posisi uang per dompet (Laci → Server → E-wallet → Bank), Total kas, lalu
 * Pendapatan, HPP, Untung kotor, Pengeluaran, Untung bersih.
 */

export const KIND_ORDER: WalletKind[] = ['cash', 'server', 'ewallet', 'bank'];

export type RecapWallet = { id: string; name: string; kind: WalletKind; balance: number };

export type Recap = {
  day: string;
  count: number;
  revenue: number;
  /** HPP = pendapatan − untung kotor (selalu cocok dengan untung di Penjualan). */
  cost: number;
  grossProfit: number;
  expense: number;
  netProfit: number;
  /** Penjualan utang hari itu (sudah termasuk pendapatan, belum jadi uang). */
  debt: number;
  wallets: RecapWallet[];
  totalCash: number;
};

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

/** Total pengeluaran satu hari usaha: semua baris akun `expense:*` (pembatalan otomatis mengurangi). */
export function expenseOn(journals: Journal[], day: string) {
  let sum = 0;
  for (const j of journals) {
    if (j.day !== day) continue;
    for (const l of j.lines) if (l.acc.startsWith('expense:')) sum += l.amt;
  }
  return sum;
}

export function buildRecap(
  day: string,
  sales: { count: number; revenue: number; profit: number; debt: number },
  expense: number,
  wallets: RecapWallet[],
): Recap {
  return {
    day,
    count: sales.count,
    revenue: sales.revenue,
    cost: sales.revenue - sales.profit,
    grossProfit: sales.profit,
    expense,
    netProfit: sales.profit - expense,
    debt: sales.debt,
    wallets,
    totalCash: wallets.reduce((s, w) => s + w.balance, 0),
  };
}

/** "2026-12-21" → "21/12/2026" (format tanggal Google Sheet berbahasa Indonesia). */
const sheetDate = (day: string) => day.split('-').reverse().join('/');

export function recapHeader(r: Pick<Recap, 'wallets'>) {
  return ['Tanggal', ...r.wallets.map((w) => w.name), 'Total kas', 'Pendapatan', 'HPP', 'Untung kotor', 'Pengeluaran', 'Untung bersih'];
}

export function recapValues(r: Recap): (string | number)[] {
  return [
    sheetDate(r.day),
    ...r.wallets.map((w) => w.balance),
    r.totalCash,
    r.revenue,
    r.cost,
    r.grossProfit,
    r.expense,
    r.netProfit,
  ];
}

/**
 * Teks untuk ditempel ke Google Sheet: dipisah TAB (langsung masuk ke kolom masing-masing),
 * angka tanpa titik ribuan supaya Sheet membacanya sebagai angka.
 * `withHeader` untuk tempelan pertama (baris judul kolom ikut).
 */
export function recapTsv(r: Recap, withHeader = false) {
  const clean = (v: string | number) => String(v).replace(/[\t\r\n]/g, ' ');
  const rows = [...(withHeader ? [recapHeader(r)] : []), recapValues(r)];
  return rows.map((row) => row.map(clean).join('\t')).join('\n');
}
