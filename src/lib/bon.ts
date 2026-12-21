import type { Sale } from './ledger.ts';
import type { Journal, Line } from './wallets.ts';
import { mergeLines, reverseLines } from './wallets.ts';

/** Bon pelanggan (piutang) — hitungan murni. Bon = penjualan `debt`; pelunasan = jurnal settle/unsettle. */

const isSettlement = (j: Journal) => j.meta?.act === 'settle' || j.meta?.act === 'unsettle';

/** Uang pelunasan dari satu jurnal: + diterima, − dibatalkan. */
export const settledIn = (j: Journal) =>
  isSettlement(j) ? j.lines.reduce((s, l) => (l.acc === 'receivable' ? s - l.amt : s), 0) : 0;

/** Total yang sudah dilunasi untuk satu bon. */
export const settledFor = (journals: Journal[], saleId: string) =>
  journals.reduce((s, j) => (j.ref === saleId ? s + settledIn(j) : s), 0);

/** Baris jurnal yang membatalkan semua pelunasan satu bon (uang keluar dari dompet yang dulu menerimanya). */
export const unsettleLines = (journals: Journal[], saleId: string): Line[] =>
  mergeLines(reverseLines(journals.filter((j) => j.ref === saleId && isSettlement(j)).flatMap((j) => j.lines)));

export type Bon = { sale: Sale; settled: number; remaining: number };

/** Bon yang belum lunas, paling lama dulu (yang paling perlu ditagih). */
export function openBons(sales: Sale[], journals: Journal[]): Bon[] {
  return sales
    .filter((s) => s.paymentMethod === 'debt' && !s.voided)
    .map((sale) => {
      const settled = settledFor(journals, sale.id);
      return { sale, settled, remaining: sale.total - settled };
    })
    .filter((b) => b.remaining > 0)
    .sort((a, b) => a.sale.clientCreatedAt - b.sale.clientCreatedAt);
}

export function validateSettle(remaining: number, amount: number, walletId: string | undefined): string | null {
  if (!walletId) return 'Pilih uangnya masuk ke mana.';
  if (!(amount > 0)) return 'Isi jumlah yang dibayar.';
  if (amount > remaining) return 'Jumlahnya lebih besar dari sisa bon.';
  return null;
}
