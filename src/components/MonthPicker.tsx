import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { shiftMonth } from '../lib/day';
import { colors, font } from '../theme';

const FMT = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' });

/** ‹ Des 2026 › di Laporan bulanan, pasangan DayPicker. › mati di bulan ini. */
export function MonthPicker({ month, last, onChange }: { month: string; last: string; onChange: (month: string) => void }) {
  const end = month >= last;
  const [y, m] = month.split('-').map(Number);
  return (
    <View style={styles.row}>
      <Pressable onPress={() => onChange(shiftMonth(month, -1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bulan sebelumnya">
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <Text style={font(600, 13.5)} accessibilityLiveRegion="polite">{FMT.format(new Date(y, m - 1, 1))}</Text>
      <Pressable
        onPress={() => onChange(shiftMonth(month, 1))}
        disabled={end}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Bulan berikutnya"
        accessibilityState={{ disabled: end }}
      >
        <Ionicons name="chevron-forward" size={20} color={end ? '#B9C0C6' : colors.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 6 } });
