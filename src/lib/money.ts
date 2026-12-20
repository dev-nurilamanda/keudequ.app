import { formatNumber } from './format.ts';

/** Hanya angka, tanpa nol di depan, maks 10 digit (Rp9.999.999.999). */
export const cleanDigits = (t: string) => t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);

/**
 * Kotak uang tanpa kedip (temuan video 42184): isi TextInput = angka MENTAH yang diketik,
 * jadi Android tidak pernah ditimpa JS di tengah ketikan. Titik ribuan hanya TAMPILAN
 * (Text di atas TextInput yang teksnya transparan).
 */
export function moneyField(value: string) {
  return { input: value, display: value ? formatNumber(Number(value)) : '' };
}
