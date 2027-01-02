import type { TextStyle } from 'react-native';

/**
 * Tema KeudeQu — dari desain "KeudeQu desain UX & UI - Penjualan" (Nuril).
 * Latar abu muda, kartu putih full rounded, kartu ringkasan hitam, aksen hijau mint.
 * Tanpa bayangan. Blur hanya di tepi bawah (BottomEdge) dan hanya di Android 12+ (modules/edge-blur): ringan di HP kelas bawah.
 */
export const colors = {
  background: '#F1F3F4',
  card: '#FFFFFF',
  ink: '#101418', // teks utama, kartu hero, pilihan aktif
  muted: '#56616B', // teks sekunder
  faint: '#68737C', // transaksi dibatalkan
  heroMuted: '#C3CAD0', // label di kartu hitam
  line: '#E6E9EB', // garis pemisah baris
  field: '#F1F3F4', // latar input di dalam kartu putih
  pressed: '#E1E5E8', // baris & kartu saat ditekan: wajib beda dari background, card, field, line
  mint: '#3DDC97', // tombol utama, angka untung di kartu hitam
  profit: '#0B7A4B', // untung, judul bagian, toast
  loss: '#B3261E', // rugi, error, batal
  debt: '#8A4B00', // keterangan utang
  overlay: 'rgba(16,20,24,0.45)',
} as const;

/**
 * Warna saat ditekan (Nuril, video 42355): tombol TIDAK dibuat transparan — latar abu tembus
 * dan tombol terlihat luntur. Gantinya warna sedikit lebih gelap + mengecil 3%.
 * Baris & kartu (video 42424) memakai colors.pressed; dulu colors.field, yang sama persis dengan
 * warna latar sehingga kartu seperti hilang. Dijaga tests/theme.test.mjs.
 */
const PRESSED: Record<string, string> = {
  [colors.mint]: '#2FC584',
  [colors.card]: colors.pressed,
  [colors.field]: colors.pressed,
  [colors.ink]: '#2A3038',
};
export const pressedBg = (bg: string) => PRESSED[bg] ?? bg;
export const pressedScale = { transform: [{ scale: 0.97 }] } as const;

/** Kartu hitam utama: hijau tipis dari sudut kanan atas (Nuril 2 Jan). Penjualan memakai PolaHeader, kalkulator tetap polos. */
export const heroGlow = {
  experimental_backgroundImage: 'radial-gradient(circle at 100% 0%, rgba(61,220,151,0.24) 0%, rgba(61,220,151,0.08) 38%, rgba(61,220,151,0) 72%)',
} as const;

export const radius = {
  card: 28,
  sheet: 36,
  pill: 999,
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

/**
 * Plus Jakarta Sans (OFL). Di Android, fontWeight TIDAK memilih file font kustom,
 * jadi setiap ketebalan memakai nama keluarga font sendiri.
 */
export const fonts = {
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
} as const;

export const font = (weight: keyof typeof fonts, size: number, color: string = colors.ink): TextStyle => ({
  fontFamily: fonts[weight],
  fontSize: size,
  color,
  // Angka sama lebar supaya kolom Rupiah rata.
  fontVariant: ['tabular-nums'],
});

export const type = {
  title: font(800, 24),
  sheetTitle: font(800, 21),
  navTitle: font(700, 18),
  section: font(700, 13, colors.profit),
  body: font(500, 15),
  bodyStrong: font(600, 15),
  small: font(500, 13),
  caption: font(500, 12.5, colors.muted),
  tiny: font(500, 12, colors.muted),
} as const;
