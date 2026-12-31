import type { Sale } from './ledger.ts';
import type { Journal } from './wallets.ts';

/**
 * Hari pembatalan (Nuril 1 Jan). Saat membatalkan penjualan hari lain, pemilik memilih:
 *   - hari transaksi (salah catat): penjualannya tidak dihitung; jurnal pembaliknya bertanggal hari itu.
 *   - hari ini (uang dikembalikan, `meta.late`): hari lama tetap, koreksinya masuk hari ini.
 * Sesudah laba bulannya dibagi hanya pilihan kedua. Jurnal lama tanpa `late`: bulan yang sama = tidak
 * dihitung, bulan lain = koreksi. Sama dengan Salin jurnal dan pembukuan Excel.
 */
const toggles = (j: Journal) => j.kind === 'void' || j.kind === 'unvoid';
/** Waktu sebenarnya ditekan; `at` jurnal yang masuk hari lalu hanya penempatan. */
const pressed = (j: Journal) => j.meta?.done ?? j.at;
const isLate = (j: Journal) => !!j.meta?.late || (!!j.meta?.of && j.meta.of.slice(0, 7) !== j.day.slice(0, 7));

/** Status batal tiap penjualan menurut harinya sendiri, di `month` (bulan penjualannya). `journals` harus memuat bulan itu sejak penjualannya. */
export function asBooked<T extends Pick<Sale, 'id' | 'voided' | 'journal'>>(month: string, sales: T[], journals: Journal[]): T[] {
  const last = new Map<string, Journal>();
  for (const j of journals) {
    if (!j.ref || !toggles(j) || j.meta?.late || !j.day.startsWith(month)) continue;
    const seen = last.get(j.ref);
    if (!seen || pressed(j) > pressed(seen) || (pressed(j) === pressed(seen) && j.id > seen.id)) last.set(j.ref, j);
  }
  return sales.map((s) => {
    const j = last.get(s.id);
    // Tanpa jurnal penjualan tidak ada jurnal batalnya: hanya status sekarang yang diketahui.
    const voided = j ? j.kind === 'void' : s.voided && !s.journal?.length;
    return voided === s.voided ? s : { ...s, voided };
  });
}

/** Batal/pulih penjualan hari lain yang masuk hari ini: pendapatan dan modalnya dikoreksi di hari jurnal ini. Batal = minus. */
export type Late = { kind: 'product' | 'transfer' | 'withdraw'; revenue: number; cost: number };

export function lateOn(journals: Journal[], day: string): Late[] {
  const out: Late[] = [];
  for (const j of journals) {
    if (j.day !== day || !toggles(j) || !isLate(j)) continue;
    const l: Late = { kind: j.meta?.trx ?? 'product', revenue: 0, cost: 0 };
    for (const { acc, amt } of j.lines) {
      if (acc === 'revenue' || acc === 'discount') l.revenue -= amt;
      else if (acc === 'cogs') l.cost += amt;
    }
    out.push(l);
  }
  return out;
}

/** Pembatalan terakhir penjualan ini, dan masuk ke mana. null = belum pernah, atau tanpa jurnal. */
export function lastVoid(journals: Journal[], saleDay: string): { day: string; late: boolean } | null {
  const last = journals.filter((j) => j.kind === 'void').sort((a, b) => pressed(b) - pressed(a))[0];
  return last ? { day: last.day, late: !!last.meta?.late || last.day.slice(0, 7) !== saleDay.slice(0, 7) } : null;
}

/** Boleh menulis ke hari lama? `unsure` = belum tahu labanya sudah dibagi atau belum (jawaban server belum datang). */
export type DayLock = 'open' | 'locked' | 'unsure';
export function dayLock(day: string, today: string, share: { journals: Journal[] | null; sure: boolean }): DayLock {
  if (day.slice(0, 7) === today.slice(0, 7)) return 'open';
  if (share.journals?.length) return 'locked';
  return share.journals && share.sure ? 'open' : 'unsure';
}
