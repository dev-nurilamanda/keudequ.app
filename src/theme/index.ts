import { Platform } from 'react-native';

/**
 * Tema KeudeQu — gaya iOS, komponen full rounded, "glass flat".
 * Efek kaca dibuat dari warna semi-transparan solid, TANPA blur,
 * supaya ringan di HP Android kelas bawah.
 */
export const colors = {
  background: '#F2F2F7', // iOS systemGroupedBackground
  glass: 'rgba(255,255,255,0.72)',
  glassBorder: 'rgba(60,60,67,0.08)', // garis tipis agar tepi kartu terlihat tanpa bayangan
  label: '#1C1C1E',
  secondaryLabel: '#6C6C70',
  separator: 'rgba(60,60,67,0.12)',
  primary: '#007AFF', // iOS systemBlue
  success: '#34C759',
  danger: '#FF3B30',
  warning: '#FF9500',
  digital: '#AF52DE', // iOS systemPurple
  service: '#FF9500',
  fill: 'rgba(120,120,128,0.12)', // iOS tertiarySystemFill (latar chip/search)
} as const;


export const radius = {
  card: 24,
  pill: 999, // full rounded
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const typography = {
  largeTitle: { fontSize: 34, fontWeight: '700' as const, letterSpacing: 0.4 },
  title: { fontSize: 22, fontWeight: '600' as const },
  body: { fontSize: 17, fontWeight: '400' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
};

/**
 * Bayangan tipis — hanya iOS.
 * Di Android, `elevation` pada view semi-transparan membuat bayangan tembus
 * terlihat sebagai kotak di dalam kartu, jadi Android memakai border saja.
 */
export const shadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  default: {},
});
