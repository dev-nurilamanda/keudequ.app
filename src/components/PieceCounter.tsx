import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ComponentRef, type RefObject } from 'react';
import { type ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from './Pressable';
import { DENOMINATIONS, cashLines, pressKey, type CountKey, type Pieces } from '../lib/denominations';
import { formatNumber, formatRupiah } from '../lib/format';
import { colors, font, pressedBg, pressedScale } from '../theme';
import { Card } from './Card';

const LAST = DENOMINATIONS.length - 1;
const KEYS = ['1', '2', '3', 'del', '4', '5', '6', 'up', '7', '8', '9', 'down', '0'] as const;
const SIDE = {
  del: { icon: 'backspace-outline', label: 'Hapus satu angka' },
  up: { icon: 'chevron-up', label: 'Pecahan sebelumnya' },
  down: { icon: 'chevron-down', label: 'Pecahan berikutnya' },
} as const;

/** Layar pendek: baris & tombol lebih rendah, supaya semua pecahan tetap terlihat. */
const useShort = () => useWindowDimensions().height < 840;

/** Delapan pecahan sekaligus; baris hijau = yang sedang diisi, ketuk baris lain untuk pindah. */
export function PieceTable({ pieces, active, onPick, scrollRef }: { pieces: Pieces; active: number; onPick: (i: number) => void; scrollRef: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  const short = useShort();
  // HP kecil: tabelnya tidak muat, jadi gulir mengikuti baris yang sedang diisi.
  useEffect(() => scrollRef.current?.scrollTo({ y: active < 3 ? 0 : (active - 1) * (short ? 34 : 40) }), [active, short, scrollRef]);
  return (
    <Card style={styles.card}>
      {cashLines(pieces).map((l, i) => {
        const on = i === active;
        const typed = pieces[l.value];
        return (
          <Pressable
            key={l.value}
            onPress={() => onPick(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Pecahan ${formatRupiah(l.value)}, ${l.count} lembar, ${formatRupiah(l.total)}`}
            style={({ pressed }) => [styles.row, short && styles.rowShort, on ? styles.rowOn : pressed && { backgroundColor: colors.pressed }]}
          >
            <Text style={[font(600, 15), styles.flex]}>{formatNumber(l.value)}</Text>
            <View style={styles.mid}>
              <Text style={font(800, 17, typed ? colors.ink : colors.muted)}>{typed || (on ? '' : '0')}</Text>
              {on ? <View style={styles.caret} /> : null}
            </View>
            <Text style={[font(600, 14.5, l.count ? colors.ink : colors.muted), styles.flex, styles.right]} numberOfLines={1}>{formatNumber(l.total)}</Text>
          </Pressable>
        );
      })}
    </Card>
  );
}

export function CountTotal({ value }: { value: number }) {
  return (
    <View style={styles.total}>
      <Text style={font(600, 14.5, '#FFFFFF')}>Total uang terbilang</Text>
      <Text style={[font(800, 20, '#FFFFFF'), styles.flex, styles.right]} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite">{formatRupiah(value)}</Text>
    </View>
  );
}

/** Papan angka sendiri: keyboard HP menutupi pecahan dan totalnya (Nuril 26 Des). */
export function PiecePad({
  active,
  onActive,
  onChange,
  doneLabel,
  onDone,
}: {
  active: number;
  onActive: (i: number) => void;
  onChange: (update: (p: Pieces) => Pieces) => void;
  /** Tombol hijau di pecahan terakhir. */
  doneLabel: string;
  onDone: () => void;
}) {
  const short = useShort();
  const last = active === LAST;
  const press = (k: (typeof KEYS)[number]) => {
    if (k === 'up') onActive(Math.max(0, active - 1));
    else if (k === 'down') onActive(Math.min(LAST, active + 1));
    else onChange((p) => pressKey(p, DENOMINATIONS[active], k satisfies CountKey));
  };
  return (
    <View style={styles.pad}>
      {KEYS.map((k) => {
        const side = k === 'del' || k === 'up' || k === 'down' ? SIDE[k] : null;
        const bg = side ? '#E2E6E9' : colors.card;
        return (
          <Pressable
            key={k}
            onPress={() => press(k)}
            accessibilityRole="button"
            accessibilityLabel={side ? side.label : k}
            style={({ pressed }) => [styles.key, short && styles.keyShort, { backgroundColor: bg }, pressed && [{ backgroundColor: side ? '#CDD3D7' : pressedBg(bg) }, pressedScale]]}
          >
            {side ? <Ionicons name={side.icon} size={22} color={colors.ink} /> : <Text style={font(700, 21)}>{k}</Text>}
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => (last ? onDone() : onActive(active + 1))}
        accessibilityRole="button"
        style={({ pressed }) => [styles.key, short && styles.keyShort, styles.next, { backgroundColor: pressed ? pressedBg(colors.mint) : colors.mint }]}
      >
        <Text style={font(700, 15.5)} numberOfLines={1}>{last ? doneLabel : `Lanjut: ${formatNumber(DENOMINATIONS[active + 1])}`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  right: { textAlign: 'right' },
  card: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 20, paddingHorizontal: 12 },
  rowShort: { height: 34 },
  rowOn: { backgroundColor: '#D9F7E9' },
  mid: { width: 84, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  caret: { width: 2, height: 20, marginLeft: 2, borderRadius: 1, backgroundColor: colors.profit },
  total: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.ink, borderRadius: 26, paddingHorizontal: 18, height: 52 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  key: { flexGrow: 1, flexBasis: '22%', height: 54, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  keyShort: { height: 46 },
  next: { flexBasis: '70%' },
});
