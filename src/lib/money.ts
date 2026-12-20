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

/** true bila `a` dapat diperoleh dari `b` dengan membuang beberapa huruf (urutan tetap). */
function isSubsequence(a: string, b: string) {
  let i = 0;
  for (const ch of b) if (i < a.length && ch === a[i]) i++;
  return i === a.length;
}

/**
 * Terjemahkan perubahan dari kotak asli (tak terlihat) menjadi nilai baru — video 42238.
 * Kursor asli bisa berada di mana saja (ketukan jari memindahkannya), padahal yang terlihat
 * selalu kursor di ujung kanan. Jadi posisi kursor asli diabaikan: angka baru selalu
 * ditambahkan di ujung kanan, hapus selalu dari ujung kanan. Hanya bila angka memang tersorot
 * (`hadRange`), ketikan menggantikan seluruh sorotan seperti biasa.
 */
export function applyMoneyEdit(prev: string, nextText: string, hadRange: boolean): string {
  const next = nextText.replace(/\D/g, '');
  if (hadRange) return cleanDigits(next);
  if (next.length > prev.length && isSubsequence(prev, next)) {
    let i = 0;
    let added = '';
    for (const ch of next) {
      if (i < prev.length && ch === prev[i]) i++;
      else added += ch;
    }
    return cleanDigits(prev + added);
  }
  if (next.length < prev.length && isSubsequence(next, prev)) return prev.slice(0, next.length);
  return cleanDigits(next);
}
