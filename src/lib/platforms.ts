/**
 * Daftar RESMI nama bank & e-wallet — satu-satunya sumber tulisan nama di seluruh aplikasi
 * (Transfer, nama dompet, sumber modal). Keputusan Nuril 20 Des: serasikan penulisan, cegah salah ketik.
 */
export type PlatformKind = 'bank' | 'ewallet';
export type Platform = { name: string; short: string; kind: PlatformKind };

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

const e = (name: string, short = name): Platform => ({ name, short, kind: 'ewallet' });
const b = (name: string, short = name): Platform => ({ name, short, kind: 'bank' });

/** E-wallet dulu (daftar pendek, paling sering dipakai), lalu bank. Nama lengkap, tanpa logo. */
export const PLATFORMS: Platform[] = [
  e('DANA'),
  e('GoPay'),
  e('OVO'),
  e('ShopeePay'),
  e('LinkAja'),
  b('Bank Syariah Indonesia (BSI)', 'BSI'),
  b('Bank Central Asia (BCA)', 'BCA'),
  b('Bank Rakyat Indonesia (BRI)', 'BRI'),
  b('Bank Mandiri', 'Mandiri'),
  b('Bank Negara Indonesia (BNI)', 'BNI'),
  b('Bank Aceh Syariah', 'Bank Aceh'),
  b('Bank Tabungan Negara (BTN)', 'BTN'),
  b('Bank CIMB Niaga', 'CIMB Niaga'),
  b('Bank Danamon', 'Danamon'),
  b('Bank Permata', 'Permata'),
  b('Bank OCBC Indonesia', 'OCBC'),
  b('Bank Maybank Indonesia', 'Maybank'),
  b('Bank Panin', 'Panin'),
  b('Bank Mega', 'Mega'),
  b('Bank Sinarmas', 'Sinarmas'),
  b('Bank SMBC Indonesia (Jenius)', 'SMBC Indonesia'),
  b('Bank Muamalat', 'Muamalat'),
  b('BCA Syariah'),
  b('Bank Mega Syariah', 'Mega Syariah'),
  b('Bank Jago', 'Jago'),
  b('SeaBank'),
  b('blu by BCA Digital', 'blu'),
  b('Bank Neo Commerce', 'Neo Commerce'),
  b('Allo Bank'),
  b('Superbank'),
  b('Krom Bank', 'Krom'),
  b('Bank DKI'),
  b('Bank BJB', 'BJB'),
  b('Bank Jateng'),
  b('Bank Jatim'),
  b('Bank BPD DIY', 'BPD DIY'),
  b('Bank Sumut'),
  b('Bank Nagari'),
  b('Bank Riau Kepri Syariah', 'BRK Syariah'),
  b('Bank Sumsel Babel'),
  b('Bank Jambi'),
  b('Bank Bengkulu'),
  b('Bank Lampung'),
  b('Bank Kalbar'),
  b('Bank Kalteng'),
  b('Bank Kalsel'),
  b('Bank Kaltimtara'),
  b('Bank Sulselbar'),
  b('Bank SulutGo'),
  b('Bank Sulteng'),
  b('Bank Sultra'),
  b('Bank BPD Bali', 'BPD Bali'),
  b('Bank NTB Syariah'),
  b('Bank NTT'),
  b('Bank Maluku Malut'),
  b('Bank Papua'),
];


/** Hanya tujuan Transfer (Nuril 1 Jan): bukan nama dompet, jadi di luar PLATFORMS. Admin memakai tarif yang sama dengan bank. */
export const QRIS: Platform = { name: 'QRIS', short: 'QRIS', kind: 'bank' };

/** Cari platform: cocok di nama lengkap atau singkatan, tanpa peduli huruf besar. */
export function searchPlatforms(q: string, list: Platform[] = PLATFORMS): Platform[] {
  const n = norm(q);
  if (!n) return list;
  return list.filter((p) => norm(p.name).includes(n) || norm(p.short).includes(n));
}

/** Platform yang diketik sendiri (tidak ada di daftar). Jenisnya dianggap bank. */
export const customPlatform = (typed: string): Platform => {
  const t = typed.trim().slice(0, 40);
  return { name: t, short: t, kind: 'bank' };
};


const baseName = (name: string) => norm(name.replace(/\([^)]*\)/g, ''));

/**
 * Nama resmi dari tulisan apa pun yang JELAS sama: nama lengkap, nama tanpa singkatan dalam kurung,
 * atau singkatannya ("Dana", "bsi", "Bank Syariah Indonesia"). Ketat: "BSI Kantor" tidak dianggap BSI.
 */
export function findPlatform(name: string): Platform | undefined {
  const n = norm(name);
  if (!n) return undefined;
  return PLATFORMS.find((p) => norm(p.name) === n || norm(p.short) === n || baseName(p.name) === n);
}

/** Kunci pembanding nama: tulisan berbeda dari platform yang sama → kunci sama. */
export const platformKey = (name: string) => {
  const p = findPlatform(name);
  return p ? `p:${p.name}` : norm(name);
};
