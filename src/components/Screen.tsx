import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, type } from '../theme';

type Props = {
  title: string;
  /** Teks kecil di kanan judul (mis. tanggal "Kamis, 17 Des"). */
  aside?: ReactNode;
  children: ReactNode;
};

/** Kerangka layar tab: judul 28/800 + jarak aman dari status bar (edge-to-edge). */
export function Screen({ title, aside, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 20 }]}>
      <View style={styles.header}>
        <Text style={[type.title, styles.title]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {aside ? <View style={styles.aside}>{aside}</View> : null}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  title: { flex: 1, letterSpacing: -0.5 },
  aside: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { flex: 1 },
});
