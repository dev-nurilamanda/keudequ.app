/** Hitung uang per pecahan (konsep & urutan dari Google Sheet Nuril, 24 Des). Koin dan kertas 1.000 satu baris. */
export const DENOMINATIONS = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];

/** Jumlah lembar/keping per nominal, teks mentah seperti diketik. */
export type Pieces = Record<number, string>;

export const cashLines = (pieces: Pieces) =>
  DENOMINATIONS.map((value) => ({ value, count: Number(pieces[value] || 0), total: value * Number(pieces[value] || 0) }));

export const cashTotal = (pieces: Pieces) => cashLines(pieces).reduce((s, l) => s + l.total, 0);
