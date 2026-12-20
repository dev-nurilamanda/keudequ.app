/**
 * Diskon (potongan harga) — murni, mudah diuji.
 *
 * Akuntansi (PSAK 72): diskon BUKAN beban, melainkan PENGURANG PENDAPATAN.
 * Pendapatan dicatat penuh, diskon didebit di akun kontra `discount`:
 *   Dompet (D) bayar bersih · Diskon (D) diskon · Pendapatan (K) harga penuh.
 * Laporan: pendapatan kotor − diskon = pendapatan bersih. Untung berkurang sebesar diskon.
 *
 * Diskon dipilih dari daftar siap pakai (Pengaturan, pemilik), bukan diketik bebas oleh kasir,
 * supaya harga konsisten dan setiap diskon tercatat.
 */

import { formatRupiah } from './format.ts';

/** Pilihan diskon: nominal tetap, atau "Bebas admin" (khusus Transfer/Tarik tunai). */
export type DiscountPick = { kind: 'amount'; amount: number } | { kind: 'admin' } | null;

export const DEFAULT_DISCOUNTS = [1000, 2000];
export const MAX_DISCOUNTS = 8;

/** Baca daftar diskon dari dokumen usaha; rusak/hilang → bawaan. Unik, bulat positif, urut naik. */
export function readDiscounts(v: unknown): number[] {
  if (!Array.isArray(v)) return DEFAULT_DISCOUNTS;
  const ok = v.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0);
  return [...new Set(ok)].sort((a, b) => a - b).slice(0, MAX_DISCOUNTS);
}

/** Besar diskon untuk harga `base`; tidak pernah melebihi harga (transaksi tidak bisa minus). */
export function discountOf(pick: DiscountPick, base: number): number {
  if (!pick || base <= 0) return 0;
  const d = pick.kind === 'admin' ? base : pick.amount;
  return Math.max(0, Math.min(Math.round(d), base));
}

export const pickKey = (p: DiscountPick) => (!p ? 'none' : p.kind === 'admin' ? 'admin' : `a:${p.amount}`);

export function fromKey(key: string): DiscountPick {
  if (key === 'admin') return { kind: 'admin' };
  if (key.startsWith('a:')) {
    const n = Number(key.slice(2));
    return n > 0 ? { kind: 'amount', amount: n } : null;
  }
  return null;
}

/** Pilihan dropdown Diskon: "Tanpa diskon", tiap nominal, lalu "Bebas admin" (bila diizinkan). */
export function discountOptions(list: number[], withAdmin: boolean) {
  return [
    { value: 'none', title: 'Tanpa diskon' },
    ...list.map((n) => ({ value: `a:${n}`, title: formatRupiah(n) })),
    ...(withAdmin ? [{ value: 'admin', title: 'Bebas admin', sub: 'Diskon sebesar admin' }] : []),
  ];
}
