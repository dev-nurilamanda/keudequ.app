import { closeDay } from './day.ts';
import { formatRupiah } from './format.ts';

/**
 * Rekonsiliasi (Nuril 27 Des): membandingkan saldo atau stok asli dengan catatan. HANYA mencatat hasil cek;
 * saldo, stok, dan untung tidak diubah. Sebab selisihnya dicari dan dicatat sendiri oleh pemilik.
 * Kas tunai berbeda: tetap memakai Hitung laci (jurnal `count`), lihat recap.ts.
 */
export type Check = {
  at: number;
  /** Saldo/stok asli yang diketik. */
  real: number;
  /** asli − catatan saat dicek. */
  diff: number;
};
export type Checks = Record<string, Check>;
/** w = dompet, p = produk (stok). Disimpan di dokumen usaha. */
export type ReconState = { w: Checks; p: Checks };

/** Stok boleh pecahan (1,5 m): buang ekor hitungan pecahan komputer. */
const tidy = (n: number) => Math.round(n * 1000) / 1000;

export const makeCheck = (real: number, book: number, at: number): Check => ({ at, real: tidy(real), diff: tidy(real - book) || 0 });

function readChecks(raw: unknown): Checks {
  const out: Checks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw)) {
    const c = v as Partial<Check> | null;
    if (c && [c.at, c.real, c.diff].every((n) => typeof n === 'number' && Number.isFinite(n))) out[id] = { at: c.at!, real: c.real!, diff: c.diff! };
  }
  return out;
}

/** Data rusak atau belum ada → kosong. */
export function readRecon(raw: unknown): ReconState {
  const r = (raw ?? {}) as Record<string, unknown>;
  return { w: readChecks(r.w), p: readChecks(r.p) };
}

export type GroupStatus = {
  total: number;
  /** Yang sudah dicek pada masa ini (hari ini, atau bulan ini untuk persediaan). */
  checked: number;
  /** Selisih yang belum beres, kapan pun dicek: tetap tampil sampai dicocokkan lagi. */
  diffs: number[];
  /** Waktu cek terakhir. */
  last: number | null;
  state: 'none' | 'todo' | 'diff' | 'ok';
};

/** `period` = awalan kunci hari: "2026-12-27" (hari ini) atau "2026-12" (bulan ini). */
export function groupStatus(ids: string[], checks: Checks, period: string): GroupStatus {
  const mine = ids.flatMap((id) => (checks[id] ? [checks[id]] : []));
  const checked = mine.filter((c) => closeDay(new Date(c.at)).startsWith(period)).length;
  const diffs = mine.filter((c) => c.diff).map((c) => c.diff);
  return {
    total: ids.length,
    checked,
    diffs,
    last: mine.length ? Math.max(...mine.map((c) => c.at)) : null,
    state: !ids.length ? 'none' : diffs.length ? 'diff' : checked === ids.length ? 'ok' : 'todo',
  };
}

const gap = (n: number) => `${n < 0 ? 'kurang' : 'lebih'} ${formatRupiah(Math.abs(n))}`;

/**
 * Pesan setelah menghitung laci. `now` = selisih hitungan ini, `day` = total selisih hari itu.
 * Dulu hanya totalnya yang disebut (Nuril 31 Des): hitungan yang pas tetap berbunyi "kurang",
 * dan selisih baru yang menutup selisih lama tidak diberitahukan sama sekali.
 */
export function countMessage(now: number, day: number): { title: string; text: string } {
  if (!now)
    return {
      title: 'Hitungan ini pas',
      text: `Uang di laci sama dengan catatan.${day ? ` Total selisih hari ini masih ${gap(day)}, dari hitungan sebelumnya.` : ''}`,
    };
  const total = day === now ? '' : day ? ` Total selisih hari ini jadi ${gap(day)}.` : ' Total selisih hari ini jadi nol, karena berlawanan dengan hitungan sebelumnya.';
  return {
    title: `Hitungan ini ${gap(now)}`,
    text: `Selisihnya sudah masuk untung bersih.${total} Cek transaksi, pengeluaran (termasuk dompet yang dipilih), atau uang pribadi yang belum dicatat, lalu hitung ulang bila perlu.`,
  };
}
