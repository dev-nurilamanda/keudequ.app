import { owedOf, saleTitle, type Sale } from './ledger.ts';
import { formatNumber } from './format.ts';
import type { Journal, Line } from './wallets.ts';
import { mergeLines, reverseLines, walletDeltas } from './wallets.ts';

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

/** Kartu piutang satu bon: dibuat, tiap cicilan, dan pembatalannya, dengan sisa SESUDAH tiap kejadian. Terlama dulu. */
export type BonStep = { id: string; at: number; label: string; amount: number; left: number };

export function bonTrail(sale: Pick<Sale, 'id' | 'total' | 'clientCreatedAt' | 'trx'>, journals: Journal[]): BonStep[] {
  const owed = owedOf(sale);
  let left = owed;
  const steps: BonStep[] = [{ id: sale.id, at: sale.clientCreatedAt, label: 'Bon dibuat', amount: owed, left }];
  const mine = journals.filter((j) => j.ref === sale.id && isSettlement(j)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const j of mine) {
    const paid = settledIn(j);
    left -= paid;
    steps.push({ id: j.id, at: j.at, label: paid < 0 ? 'Pelunasan dibatalkan' : 'Dibayar', amount: paid, left });
  }
  return steps;
}

/** Satu pelunasan (atau pembatalannya, amount minus). `left` null = bonnya tidak ditemukan. */
export type Settlement = { id: string; at: number; saleId: string; name: string; item: string; amount: number; left: number | null; walletIds: string[]; pending: boolean };

/** Pelunasan satu hari, untuk tab Penjualan. Bukan penjualan: tidak ikut pendapatan, untung, dan jumlah transaksi. */
export function settlementsOn(day: string, sales: Sale[], journals: Journal[]): Settlement[] {
  return journals
    .filter((j) => j.day === day && isSettlement(j) && j.ref)
    .map((j) => {
      const sale = sales.find((s) => s.id === j.ref);
      return {
        id: j.id,
        at: j.at,
        saleId: j.ref!,
        name: sale?.debtor?.trim() || 'bon',
        item: sale ? saleTitle(sale.items) : j.note,
        amount: settledIn(j),
        left: sale ? (bonTrail(sale, journals).find((s) => s.id === j.id)?.left ?? null) : null,
        walletIds: Object.keys(walletDeltas(j.lines)),
        pending: !!j.pending,
      };
    });
}

export type Bon = { sale: Sale; settled: number; remaining: number };

/** Bon yang belum lunas, paling lama dulu (yang paling perlu ditagih). */
export function openBons(sales: Sale[], journals: Journal[]): Bon[] {
  return sales
    .filter((s) => s.paymentMethod === 'debt' && !s.voided)
    .map((sale) => {
      const settled = settledFor(journals, sale.id);
      return { sale, settled, remaining: owedOf(sale) - settled };
    })
    .filter((b) => b.remaining > 0)
    .sort((a, b) => a.sale.clientCreatedAt - b.sale.clientCreatedAt);
}

/** Bon yang sudah lunas. Penjualannya sendiri tetap bertanda `debt` (tidak boleh diubah), jadi lunasnya dibaca dari jurnal. */
export const paidBonIds = (sales: Sale[], journals: Journal[]): Set<string> => {
  const open = new Set(openBons(sales, journals).map((b) => b.sale.id));
  return new Set(sales.filter((s) => s.paymentMethod === 'debt' && !s.voided && !open.has(s.id)).map((s) => s.id));
};

/** Semua bon satu orang. `bons` dari yang paling lama. */
export type Debtor = { key: string; name: string; bons: Bon[]; total: number };

/** "Budi", "budi ", "BUDI" = orang yang sama. "Bang Budi" tetap orang lain. */
const debtorKey = (name: string | undefined) => (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Satu baris per orang; yang bonnya paling lama belum dibayar di atas. */
export function groupDebtors(bons: Bon[]): Debtor[] {
  const out = new Map<string, Debtor>();
  for (const b of bons) {
    const key = debtorKey(b.sale.debtor);
    const d = out.get(key) ?? { key, name: b.sale.debtor?.trim() || 'Tanpa nama', bons: [], total: 0 };
    d.bons.push(b);
    d.total += b.remaining;
    out.set(key, d);
  }
  return [...out.values()];
}

/** Bagi satu pembayaran ke bon paling lama dulu. Bon yang tidak kebagian tetap tercantum dengan pay 0. */
export function splitPayment(bons: Bon[], amount: number): { bon: Bon; pay: number; left: number }[] {
  let rest = Math.max(0, amount);
  return bons.map((bon) => {
    const pay = Math.min(rest, bon.remaining);
    rest -= pay;
    return { bon, pay, left: bon.remaining - pay };
  });
}

/**
 * Total piutang pada `to` (akhir hari): sisa sekarang dikurangi semua perubahan sesudahnya, seperti saldo dompet.
 * Tanpa ini, bon yang dilunasi besok ikut mengubah Laporan hari ini. `journals` harus memuat semua jurnal sejak `to`.
 */
export function receivableAt(bons: Bon[], journals: Journal[], to: number): number {
  let total = 0;
  for (const b of bons) if (b.sale.journal?.length || b.sale.clientCreatedAt < to) total += b.remaining;
  for (const j of journals) if (j.at >= to) for (const l of j.lines) if (l.acc === 'receivable') total -= l.amt;
  return total;
}

/** Bayar sebagian saat bon dibuat. 0 = belum bayar apa-apa (boleh). */
export function downError(owed: number, amount: number, walletId: string | undefined): string | null {
  if (!amount) return null;
  if (amount >= owed) return `Harus kurang dari ${formatNumber(owed)}. Kalau dibayar penuh, jangan pilih Utang.`;
  return validateSettle(owed, amount, walletId);
}

export function validateSettle(remaining: number, amount: number, walletId: string | undefined): string | null {
  if (!walletId) return 'Pilih uangnya masuk ke mana.';
  if (!(amount > 0)) return 'Isi jumlah yang dibayar.';
  if (amount > remaining) return 'Jumlahnya lebih besar dari utangnya.';
  return null;
}
