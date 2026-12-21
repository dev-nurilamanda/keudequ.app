/**
 * Hari usaha KeudeQu (keputusan Nuril, 21 Des): kios tutup ±01.00, jadi satu hari usaha
 * berjalan dari 04.00 sampai 03.59 keesokan harinya. Penjualan jam 00.30 tetap masuk rekap
 * malam itu, bukan hari berikutnya.
 *
 * Kunci hari tetap "yyyy-mm-dd" = TANGGAL saat hari usaha dimulai.
 * Waktu lokal perangkat (WIB); Indonesia tanpa jam musim panas.
 */
export const CLOSE_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, '0');

/** Tanggal kalender biasa (00.00–23.59), mis. tanggal yang dipilih di kalender Android. */
export function calendarKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Hari usaha tempat waktu `d` berada: 22 Des 02.00 → "2026-12-21". */
export function dayKey(d = new Date()) {
  return calendarKey(new Date(d.getTime() - CLOSE_HOUR * 3_600_000));
}

/** "2026-12-21" → Date 21 Des 04.00 (awal hari usaha). */
export function fromDayKey(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, CLOSE_HOUR);
}

/** Awal hari usaha yang sedang berjalan pada waktu `d` (milidetik). */
export function startOfDay(d = new Date()) {
  return fromDayKey(dayKey(d)).getTime();
}

/** Geser kunci hari: shiftDay("2026-12-18", -1) → "2026-12-17". */
export function shiftDay(day: string, by: number) {
  const [y, m, d] = day.split('-').map(Number);
  return calendarKey(new Date(y, m - 1, d + by));
}

/** Rentang [mulai, akhir) hari usaha dalam milidetik. */
export function dayRange(day: string) {
  return { from: fromDayKey(day).getTime(), to: fromDayKey(shiftDay(day, 1)).getTime() };
}
