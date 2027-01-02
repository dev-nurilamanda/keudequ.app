import { useMemo, type ReactNode } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { calendarKey } from '../lib/day';
import { formatDay } from '../lib/reports';
import { colors, radius, type } from '../theme';
import { RISE } from './BottomEdge';
import { Divider } from './Card';

type Item<R> = { key: string; day: string } | { key: string; row: R; first: boolean; last: boolean };

type Props<R extends { j: { id: string; at: number } }> = {
  /** Terbaru dulu. null = belum dimuat (hanya `top` dan `bottom` yang tampil). */
  rows: R[] | null;
  today: string;
  /** Jarak dari bawah (BottomEdge). */
  space: number;
  top: ReactNode;
  bottom?: ReactNode;
  renderRow: (row: R) => ReactNode;
};

/**
 * Daftar catatan dikelompokkan per tanggal, satu kartu per hari. Hanya baris di sekitar layar yang dibuat
 * (build #124): dulu seluruh 60 hari mutasi digambar sekaligus dan gulirnya berat.
 */
export function DayList<R extends { j: { id: string; at: number } }>({ rows, today, space, top, bottom, renderRow }: Props<R>) {
  const items = useMemo(() => {
    const out: Item<R>[] = [];
    const days = (rows ?? []).map((r) => calendarKey(new Date(r.j.at)));
    (rows ?? []).forEach((row, i) => {
      const first = days[i] !== days[i - 1];
      if (first) out.push({ key: `hari ${days[i]} ${row.j.id}`, day: days[i] });
      out.push({ key: row.j.id, row, first, last: days[i] !== days[i + 1] });
    });
    return out;
  }, [rows]);
  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.key}
      initialNumToRender={12}
      windowSize={9}
      contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}
      ListHeaderComponent={<View style={styles.edge}>{top}</View>}
      ListFooterComponent={bottom ? <View style={styles.edge}>{bottom}</View> : undefined}
      renderItem={({ item }) =>
        'day' in item ? (
          <Text style={[type.section, styles.section]}>{item.day === today ? `Hari ini, ${formatDay(item.day)}` : formatDay(item.day)}</Text>
        ) : (
          <View style={[styles.row, item.first ? styles.first : styles.joined, item.last && styles.last]}>
            {item.first ? null : <Divider />}
            {renderRow(item.row)}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  edge: { gap: 8 },
  section: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 6 },
  row: { backgroundColor: colors.card, overflow: 'hidden' },
  // Menindih 1 titik: pembulatan piksel tidak menyisakan garis di antara potongan kartu.
  joined: { marginTop: -1, paddingTop: 1 },
  first: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
});
