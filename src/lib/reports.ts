import { calendarKey } from './day';

const DAY_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

/** "2026-12-17" → "Kam, 17 Des" */
export function formatDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return DAY_FMT.format(new Date(y, m - 1, d));
}

const SHORT_FMT = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });

/** "2026-11-19" → "19 Nov" */
export function formatShortDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return SHORT_FMT.format(new Date(y, m - 1, d));
}

const MONTH_FMT = new Intl.DateTimeFormat('id-ID', { month: 'long' });
/** "2026-12-17" → "Desember" */
export const monthOf = (day: string) => MONTH_FMT.format(new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, 1));

const TIME_FMT = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
export const formatTime = (ms: number) => TIME_FMT.format(new Date(ms));

/** Jam di daftar. Yang dimasukkan ke hari lalu tidak punya jam di hari itu: sebut kapan dicatatnya. */
export const listTime = (at: number, done?: number) => (done ? `Dicatat ${formatShortDay(calendarKey(new Date(done)))} ${formatTime(done)}` : formatTime(at));

/** Tanggal dan jam kejadian yang sebenarnya: "Jum, 25 Des · 01.19". Jangan menggabungkan `day` pembukuan dengan jam. */
export const formatWhen = (ms: number) => `${formatDay(calendarKey(new Date(ms)))} · ${formatTime(ms)}`;
