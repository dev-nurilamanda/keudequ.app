/**
 * Pengingat (Nuril 28 Des): catatan pemilik dengan tanggal berakhir, mis. "Kembalian kurang 1.000".
 * Tidak menyentuh uang: saldo, laci, dan untung tidak berubah.
 */
export type Note = {
  id: string;
  text: string;
  /** Waktu dicatat (ms). */
  at: number;
  /** Tanggal berakhir "yyyy-mm-dd". */
  due: string;
  /** Waktu ditekan Selesai (ms); 0 = belum selesai. */
  doneAt: number;
};

export const MAX_NOTE = 200;

/** Data rusak → null (tidak ditampilkan). */
export function readNote(id: string, raw: unknown): Note | null {
  const d = (raw ?? {}) as Partial<Note>;
  if (typeof d.text !== 'string' || typeof d.at !== 'number' || typeof d.due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.due)) return null;
  return { id, text: d.text, at: d.at, due: d.due, doneAt: typeof d.doneAt === 'number' ? d.doneAt : 0 };
}

/** Yang paling dekat berakhir di atas. */
export const byDue = (a: Note, b: Note) => a.due.localeCompare(b.due) || a.at - b.at;

/** Lewat tanggal tetap dihitung belum selesai: hanya tombol Selesai yang menghilangkannya. */
export const dueState = (due: string, today: string): 'late' | 'today' | 'later' => (due < today ? 'late' : due === today ? 'today' : 'later');

/** Kios buka 13.00. Yang baru dicatat sesudah itu untuk hari yang sama diingatkan 20.00, seperti bon. */
const HOURS = [13, 20];

/** Waktu notifikasi satu catatan; null = dicatat terlalu malam pada hari berakhirnya. */
export function alarmAt(n: Pick<Note, 'at' | 'due'>): number | null {
  const [y, m, d] = n.due.split('-').map(Number);
  return HOURS.map((h) => new Date(y, m - 1, d, h).getTime()).find((t) => t > n.at) ?? null;
}

/** Semua waktu notifikasi, tanpa dobel: beberapa catatan di jam yang sama = satu notifikasi. */
export const alarmTimes = (notes: Note[]) => [...new Set(notes.map(alarmAt).filter((t) => t !== null))].sort((a, b) => a - b);
