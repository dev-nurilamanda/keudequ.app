/**
 * Tema KeudeQu — gaya iOS, komponen full rounded, "glass flat".
 * Efek kaca dibuat dari warna semi-transparan solid, TANPA blur,
 * supaya ringan di HP Android kelas bawah.
 */
export const colors = {
  background: '#F2F2F7', // iOS systemGroupedBackground
  glass: 'rgba(255,255,255,0.72)',
  glassBorder: 'rgba(255,255,255,0.9)',
  label: '#1C1C1E',
  secondaryLabel: '#6C6C70',
  separator: 'rgba(60,60,67,0.12)',
  primary: '#007AFF', // iOS systemBlue
  success: '#34C759',
  danger: '#FF3B30',
  warning: '#FF9500',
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

/** Bayangan tipis; elevation rendah agar murah di Android. */
export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;
