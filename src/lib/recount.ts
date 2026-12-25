/**
 * Hitung ulang angka turunan dari buku penjualan (murni, tanpa Firebase — mudah diuji).
 *
 * Sumber kebenaran = dokumen penjualan. "Terjual" produk dan ringkasan harian hanyalah
 * TURUNAN yang disimpan agar cepat dibaca; bila meleset (mis. dicatat versi lama),
 * keduanya bisa disusun ulang dari penjualan. Penjualan sendiri tidak pernah diubah.
 * Stok TIDAK dihitung ulang: stok juga diubah tangan (restock, koreksi), bukan hanya oleh penjualan.
 */
import { methodTotals, type Sale } from './ledger.ts';

export type DayTotals = {
  total: number;
  count: number;
  profit: number;
  byMethod: Record<string, number>;
  voided: number;
};

export type RecountSale = Pick<Sale, 'items' | 'total' | 'profit' | 'paymentMethod' | 'accountId' | 'split' | 'voided' | 'day'>;
export type RecountProduct = { id: string; name: string; sold?: number };

export type ProductFix = { id: string; name: string; from: number; to: number };
export type DayFix = { day: string; from: DayTotals | null; to: DayTotals };
export type RecountPlan = { products: ProductFix[]; days: DayFix[]; sales: number };

const zero = (): DayTotals => ({ total: 0, count: 0, profit: 0, byMethod: {}, voided: 0 });

/** Total dari penjualan Sah: jumlah terjual per produk & ringkasan per hari. */
export function recount(sales: RecountSale[]) {
  const sold: Record<string, number> = {};
  const days: Record<string, DayTotals> = {};
  for (const s of sales) {
    if (s.voided) {
      (days[s.day] ??= zero()).voided += 1;
      continue;
    }
    for (const it of s.items) sold[it.productId] = (sold[it.productId] ?? 0) + it.qty;
    const d = (days[s.day] ??= zero());
    d.total += s.total;
    d.count += 1;
    d.profit += s.profit;
    for (const [k, v] of Object.entries(methodTotals(s))) d.byMethod[k] = (d.byMethod[k] ?? 0) + v;
  }
  return { sold, days };
}

/** Kunci bernilai 0 dianggap tidak ada (sisa increment lalu dibatalkan). */
function sameMethods(a: Record<string, number>, b: Record<string, number>) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  return true;
}

export function sameDay(a: DayTotals | null, b: DayTotals) {
  const x = a ?? zero();
  return (
    x.total === b.total &&
    x.count === b.count &&
    x.profit === b.profit &&
    (x.voided ?? 0) === b.voided &&
    sameMethods(x.byMethod, b.byMethod)
  );
}

/**
 * Bandingkan angka tersimpan dengan hasil hitung ulang; hanya yang BERBEDA masuk rencana.
 * Hari yang punya ringkasan tapi tidak punya penjualan Sah → dinolkan.
 */
export function recountPlan(
  sales: RecountSale[],
  products: RecountProduct[],
  summaries: Record<string, DayTotals>,
): RecountPlan {
  const { sold, days } = recount(sales);
  const productFixes = products
    .map((p) => ({ id: p.id, name: p.name, from: p.sold ?? 0, to: sold[p.id] ?? 0 }))
    .filter((f) => f.from !== f.to)
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const allDays = [...new Set([...Object.keys(days), ...Object.keys(summaries)])].sort().reverse();
  const dayFixes = allDays
    .map((day) => ({ day, from: summaries[day] ?? null, to: days[day] ?? zero() }))
    .filter((f) => !sameDay(f.from, f.to));
  return { products: productFixes, days: dayFixes, sales: sales.length };
}
