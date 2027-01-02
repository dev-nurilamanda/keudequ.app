import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, type } from '../theme';
import { PolaHeader } from './PolaHeader';
import { RoundButton } from './RoundButton';

type Props = {
  title: string;
  /** Teks kecil di kanan judul (mis. tanggal "Kamis, 17 Des"). */
  aside?: ReactNode;
  /** Ada → dibuka sebagai halaman (tombol kembali + judul tengah), mis. Laporan dari Lainnya. */
  onBack?: () => void;
  /** Hanya dengan onBack: isi lebar di kanan (mis. tanggal), judulnya jadi rata kiri. */
  nav?: ReactNode;
  /** Kepala hitam menyatu dengan isi: hanya Penjualan (Nuril 25 Des), supaya tetap istimewa. */
  dark?: boolean;
  children: ReactNode;
};

/** Kerangka layar tab: judul 28/800 + jarak aman dari status bar (edge-to-edge). */
export function Screen({ title, aside, onBack, nav, dark, children }: Props) {
  const insets = useSafeAreaInsets();
  if (onBack) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
          <Text style={[type.navTitle, styles.headTitle, !!nav && styles.left]} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {nav ? <View style={styles.aside}>{nav}</View> : <View style={styles.side}>{aside}</View>}
        </View>
        <View style={styles.body}>{children}</View>
      </View>
    );
  }
  return (
    <View style={[styles.root, dark && { backgroundColor: colors.ink }, { paddingTop: insets.top + 6 }]}>
      {dark ? <PolaHeader /> : null}
      <View style={styles.header}>
        <Text style={[type.title, styles.title, dark && { color: '#FFFFFF' }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {aside ? <View style={styles.aside}>{aside}</View> : null}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  // Tinggi tetap 44: judul semua tab sejajar, dengan atau tanpa tombol bulat di kanannya.
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16, marginBottom: 10, gap: 8 },
  title: { flex: 1, letterSpacing: -0.5 },
  aside: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  headTitle: { flex: 1, textAlign: 'center' },
  left: { textAlign: 'left' },
  side: { width: 44, alignItems: 'flex-end' },
  body: { flex: 1 },
});
