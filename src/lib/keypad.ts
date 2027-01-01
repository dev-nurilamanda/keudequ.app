import { formatNumber } from './format.ts';
import { cleanDigits } from './money.ts';

/**
 * Keypad berkalkulator di Transfer & Tarik tunai (Nuril 1 Jan).
 * Hitungan = teks seperti "50000+25000"; perkalian didahulukan. Tanpa bagi: hasilnya bisa pecahan.
 */
export type Op = '+' | '-' | 'x';
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'del' | 'clear' | '=' | Op;

/** Sama dengan batas kotak uang: 10 angka. */
const MAX = 9_999_999_999;
const isOp = (k: string): k is Op => k === '+' || k === '-' || k === 'x';
const parts = (sum: string) => sum.split(/([+\-x])/);
export const hasOp = (sum: string) => /[+\-x]/.test(sum);

export type Sum = { value: number; /** Terisi = belum boleh disimpan. */ problem?: 'open' | 'minus' | 'big' };

export function solve(sum: string): Sum {
  const p = parts(sum);
  const open = p.length > 1 && !p.at(-1);
  const list = open ? p.slice(0, -2) : p;
  let total = 0;
  let sign = 1;
  let term = Number(list[0] || 0);
  for (let i = 1; i < list.length; i += 2) {
    const n = Number(list[i + 1]);
    if (list[i] === 'x') term *= n;
    else {
      total += sign * term;
      sign = list[i] === '-' ? -1 : 1;
      term = n;
    }
  }
  const value = total + sign * term;
  return { value, ...(value < 0 ? { problem: 'minus' as const } : value > MAX ? { problem: 'big' as const } : open ? { problem: 'open' as const } : {}) };
}

/** Yang masuk ke kolomnya: '' bila nol, minus, atau terlalu besar. */
export function sumValue(sum: string) {
  const { value } = solve(sum);
  return value > 0 && value <= MAX ? String(value) : '';
}

/**
 * Satu ketukan. `sum` null = kolom baru disentuh: angka mengganti isi lama, tanda hitung melanjutkannya.
 * Mengembalikan null bila hitungannya selesai.
 */
export function pressPad(sum: string | null, value: string, key: PadKey): string | null {
  if (key === 'clear') return '';
  if (key === '=') return sum === null || ['minus', 'big'].includes(solve(sum).problem ?? '') ? sum : null;
  if (isOp(key)) {
    const base = sum ?? value;
    if (!base) return sum;
    return (isOp(base.at(-1)!) ? base.slice(0, -1) : base) + key;
  }
  if (sum === null) return key === 'del' ? '' : cleanDigits(key).replace(/^0$/, '');
  if (key === 'del') return sum.slice(0, -1);
  const p = parts(sum);
  const last = p.pop()!;
  // Nol di depan dibuang, tetapi "50.000 − 0" tetap hitungan yang sah.
  const next = cleanDigits(last + key);
  return p.join('') + (p.length ? next : next.replace(/^0$/, ''));
}

const SIGN: Record<Op, string> = { '+': '+', '-': '−', x: '×' };
/** "50000+25000" → "50.000 + 25.000" */
export const sumText = (sum: string) => parts(sum).map((t) => (isOp(t) ? SIGN[t] : t && formatNumber(Number(t)))).filter(Boolean).join(' ');
