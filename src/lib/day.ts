/**
 * Hari KeudeQu. Sejak 26 Des 2026 satu hari = satu tanggal kalender, 00.00–23.59 (keputusan Nuril, 25 Des):
 * tanggalnya sama dengan riwayat di aplikasi server, bank, dan e-wallet.
 *
 * Sebelum itu satu hari berjalan 04.00–03.59 besoknya. Catatan lama sudah tersimpan dengan `day` itu dan
 * jurnal tidak bisa diubah, jadi hari lama tetap dibaca dengan batas lamanya. 25 Des = hari peralihan:
 * mulai 04.00, selesai 23.59, supaya tidak ada jam yang hilang atau terhitung dua kali.
 *
 * Kunci hari "yyyy-mm-dd". Waktu lokal perangkat (WIB); Indonesia tanpa jam musim panas.
 */
const CALENDAR_FROM = '2026-12-26';
const OLD_START_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, '0');

/** Tanggal kalender biasa (00.00–23.59), mis. tanggal yang dipilih di kalender Android. */
export function calendarKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Hari pembukuan tempat waktu `d` berada (lihat atas). Untuk menulis tanggal kejadian, pakai `calendarKey`. */
export function dayKey(d = new Date()) {
  const date = calendarKey(d);
  return date >= CALENDAR_FROM ? date : calendarKey(new Date(d.getTime() - OLD_START_HOUR * 3_600_000));
}

/** Awal hari: "2026-12-27" → 27 Des 00.00; hari lama "2026-12-21" → 21 Des 04.00. */
export function fromDayKey(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, day >= CALENDAR_FROM ? 0 : OLD_START_HOUR);
}

/** Awal hari yang sedang berjalan pada waktu `d` (milidetik). */
export function startOfDay(d = new Date()) {
  return fromDayKey(dayKey(d)).getTime();
}

/** Geser kunci hari: shiftDay("2026-12-18", -1) → "2026-12-17". */
export function shiftDay(day: string, by: number) {
  const [y, m, d] = day.split('-').map(Number);
  return calendarKey(new Date(y, m - 1, d + by));
}

/** Geser bulan "yyyy-mm": shiftMonth("2026-12", 1) → "2027-01". */
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  return calendarKey(new Date(y, m - 1 + by, 1)).slice(0, 7);
}

/** Rentang [mulai, akhir) satu bulan, mengikuti batas hari pertamanya masing-masing. */
export function monthRange(month: string) {
  return { from: fromDayKey(`${month}-01`).getTime(), to: fromDayKey(`${shiftMonth(month, 1)}-01`).getTime() };
}

/** Rentang [mulai, akhir) satu hari dalam milidetik. */
export function dayRange(day: string) {
  return { from: fromDayKey(day).getTime(), to: fromDayKey(shiftDay(day, 1)).getTime() };
}

/**
 * Batas tutup kasir dan tutup buku (Nuril 1 Jan): sampai 01.00, menghitung laci dan mencocokkan saldo masih
 * milik hari kemarin, dan bulan lama belum boleh dibagi labanya. Transaksi tetap berganti hari jam 00.00.
 */
const CLOSE_HOUR = 1;
export const closeDay = (d = new Date()) => dayKey(new Date(d.getTime() - CLOSE_HOUR * 3_600_000));

/**
 * Waktu untuk kejadian yang dicatat sekarang tetapi masuk hari `day`: di detik terakhir hari itu, urut menurut
 * waktu mencatatnya. Waktu sebenarnya disimpan terpisah (`done` / `recordedAt`).
 */
export function backAt(day: string, now = Date.now()) {
  const { to } = dayRange(day);
  if (now < to) return now;
  const late = now - to;
  return to - 1000 + Math.floor((998 * late) / (late + 3_600_000));
}
