import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';

/** Tiga bagian laba, warnanya sama di Laporan dan di pengaturannya. */
export const SHARE_PARTS = [
  { key: 'capital', label: 'Tanam modal', hint: 'Stok dan saldo deposit', color: colors.ink },
  { key: 'personal', label: 'Ambil pribadi', hint: 'Upahmu, bebas dipakai', color: colors.mint },
  { key: 'reserve', label: 'Dana cadangan', hint: 'HP rusak, bon macet, laci kurang', color: '#A9B4BC' },
] as const;

export function ShareBar({ value }: { value: Record<(typeof SHARE_PARTS)[number]['key'], number> }) {
  return (
    <View style={styles.bar}>
      {SHARE_PARTS.map((p) => (value[p.key] > 0 ? <View key={p.key} style={{ flex: value[p.key], backgroundColor: p.color }} /> : null))}
    </View>
  );
}

export function ShareRow({ part, percent, sub, children }: { part: (typeof SHARE_PARTS)[number]; percent?: number; sub?: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: part.color }]} />
      <View style={styles.flex}>
        <Text style={font(600, 14.5)}>
          {part.label}
          {percent === undefined ? null : <Text style={font(500, 12.5, colors.muted)}> {percent}%</Text>}
        </Text>
        {sub ? <Text style={font(500, 12, colors.muted)}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  flex: { flex: 1 },
});
