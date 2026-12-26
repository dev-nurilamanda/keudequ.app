/** Hitung uang per pecahan (konsep & urutan dari Google Sheet Nuril, 24 Des). Koin dan kertas 1.000 satu baris. */
export const DENOMINATIONS = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];

/** Jumlah lembar/keping per nominal, teks mentah seperti diketik. */
export type Pieces = Record<number, string>;

export const cashLines = (pieces: Pieces) =>
  DENOMINATIONS.map((value) => ({ value, count: Number(pieces[value] || 0), total: value * Number(pieces[value] || 0) }));

export const cashTotal = (pieces: Pieces) => cashLines(pieces).reduce((s, l) => s + l.total, 0);

export type CountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'del';

/** Satu ketukan papan angka pada satu pecahan. Paling banyak 4 angka, tanpa nol di depan. */
export function pressKey(pieces: Pieces, value: number, key: CountKey): Pieces {
  const now = pieces[value] ?? '';
  if (key === 'del') return { ...pieces, [value]: now.slice(0, -1) };
  if (now.length >= 4) return pieces;
  return { ...pieces, [value]: String(Number(now + key)) };
}
