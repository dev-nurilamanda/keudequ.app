import type { Sale } from './ledger.ts';
import type { Journal } from './wallets.ts';

/**
 * Tutup buku (Nuril 31 Des): bulan yang sudah lewat tidak berubah lagi.
 * Batal di bulan yang sama = penjualannya tidak dihitung. Batal (atau pulih) di bulan berikutnya = bulan
 * lama tetap, koreksinya masuk hari pembatalan. Sama dengan Salin jurnal dan pembukuan Excel.
 */
const toggles = (j: Journal) => j.kind === 'void' || j.kind === 'unvoid';

/** Status batal tiap penjualan pada akhir `month` (bulan penjualannya). `journals` harus memuat bulan itu sejak penjualannya. */
export function asBooked<T extends Pick<Sale, 'id' | 'voided' | 'journal'>>(month: string, sales: T[], journals: Journal[]): T[] {
  const last = new Map<string, Journal>();
  for (const j of journals) {
    if (!j.ref || !toggles(j) || !j.day.startsWith(month)) continue;
    const seen = last.get(j.ref);
    if (!seen || j.at > seen.at || (j.at === seen.at && j.id > seen.id)) last.set(j.ref, j);
  }
  return sales.map((s) => {
    const j = last.get(s.id);
    // Tanpa jurnal penjualan tidak ada jurnal batalnya: hanya status sekarang yang diketahui.
    const voided = j ? j.kind === 'void' : s.voided && !s.journal?.length;
    return voided === s.voided ? s : { ...s, voided };
  });
}

/** Batal/pulih penjualan bulan lain: pendapatan dan modalnya dikoreksi di hari jurnal ini. Batal = minus. */
export type Late = { kind: 'product' | 'transfer' | 'withdraw'; revenue: number; cost: number };

export function lateOn(journals: Journal[], day: string): Late[] {
  const out: Late[] = [];
  for (const j of journals) {
    if (j.day !== day || !toggles(j) || !j.meta?.of || j.meta.of.slice(0, 7) === day.slice(0, 7)) continue;
    const l: Late = { kind: j.meta.trx ?? 'product', revenue: 0, cost: 0 };
    for (const { acc, amt } of j.lines) {
      if (acc === 'revenue' || acc === 'discount') l.revenue -= amt;
      else if (acc === 'cogs') l.cost += amt;
    }
    out.push(l);
  }
  return out;
}

/** Pembatalannya jatuh di bulan sesudah penjualannya, jadi bulan penjualan itu tidak ikut berubah. */
export const closedBefore = (saleDay: string, day: string) => saleDay.slice(0, 7) < day.slice(0, 7);
