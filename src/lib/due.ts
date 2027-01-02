import { calendarKey } from './day.ts';

/** Jatuh tempo bon (Nuril 2 Jan): tanggal kalender "yyyy-mm-dd" yang dijanjikan pelanggan. */

const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)));

/** Jarak hari dari hari ini; minus = sudah lewat. */
export const daysUntil = (today: string, due: string) => Math.round((utc(due) - utc(today)) / 86_400_000);

export function dueText(today: string, due: string) {
  const n = daysUntil(today, due);
  return n === 0 ? 'hari ini' : n === 1 ? 'besok' : n > 0 ? `${n} hari lagi` : `lewat ${-n} hari`;
}

/** Hanya tanggal yang utuh; isi lain dari data lama diabaikan. */
export const readDue = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** Yang paling dulu ditagih. */
export const firstDue = (dues: (string | undefined)[]) => dues.filter((d): d is string => !!d).sort()[0];

/** Kalender satu bulan, Senin dulu. '' = kotak kosong di awal dan akhir. */
export function monthWeeks(month: string): string[][] {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const cells = [...Array<string>(lead).fill(''), ...Array.from({ length: count }, (_, i) => calendarKey(new Date(y, m - 1, i + 1)))];
  while (cells.length % 7) cells.push('');
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
