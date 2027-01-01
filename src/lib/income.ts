import { reverseLines, wacc, type Journal, type Line } from './wallets.ts';

/**
 * Pendapatan lain (Nuril 1 Jan): bunga bank dan cashback yang masuk sendiri ke rekening atau e-wallet.
 * Jurnal `move` dengan akun `income:<jenis>`: Dompet (D) / Pendapatan lain (K). Ikut untung bersih, bukan penjualan.
 * Salah catat tidak dihapus: dibuat jurnal balik `unincome` (ref = jurnal asal).
 * Cashback yang langsung cair saat transfer dicatat di transfernya (transfer.ts), bukan di sini.
 */
export type IncomeType = 'bunga' | 'cashback';
export const INCOME_TYPES: { value: IncomeType; label: string }[] = [
  { value: 'bunga', label: 'Bunga' },
  { value: 'cashback', label: 'Cashback' },
];
const PREFIX = 'income:';
export const isIncome = (acc: string) => acc.startsWith(PREFIX);
/** "income:bunga" → "Bunga". */
export const incomeName = (acc: string) => INCOME_TYPES.find((t) => t.value === acc.slice(PREFIX.length))?.label ?? 'Pendapatan lain';

export const incomeLines = (type: IncomeType, walletId: string, amount: number): Line[] =>
  amount > 0 ? [{ acc: wacc(walletId), amt: amount }, { acc: PREFIX + type, amt: -amount }] : [];

export const unincomeLines = (j: Pick<Journal, 'lines'>) => reverseLines(j.lines);

/** Pendapatan lain satu hari; pembatalannya mengurangi di hari dibatalkan. */
export const incomeOn = (journals: Journal[], day: string) =>
  journals.reduce((s, j) => (j.day === day ? j.lines.reduce((a, l) => (isIncome(l.acc) ? a - l.amt : a), s) : s), 0);

/** Saldo asli dibanding catatan; selisihnya = bunga atau cashback. */
export function incomeError(typed: string, book: number): string | null {
  if (!typed) return 'Isi saldo aslinya.';
  const diff = Number(typed) - book;
  if (!diff) return 'Saldonya sudah sama dengan catatan, tidak ada yang perlu dicatat.';
  return diff < 0 ? 'Saldo asli lebih kecil dari catatan, jadi ini bukan bunga atau cashback. Biasanya ada biaya admin atau uang keluar yang belum dicatat.' : null;
}
