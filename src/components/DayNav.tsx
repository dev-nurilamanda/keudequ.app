import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { shiftDay } from '../lib/day';
import { formatDay } from '../lib/reports';
import { colors, font, radius, type } from '../theme';

/** Kartu ‹ hari › di Laporan & Riwayat. › mati di hari ini. */
export function DayNav({ day, today, sub, onChange }: { day: string; today: string; sub: string; onChange: (day: string) => void }) {
  const isToday = day >= today;
  return (
    <View style={styles.dayNav}>
      <Pressable onPress={() => onChange(shiftDay(day, -1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hari sebelumnya" style={styles.btn}>
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <View style={styles.flex}>
        <Text style={[font(700, 15), styles.center]}>{isToday ? `Hari ini, ${formatDay(day)}` : formatDay(day)}</Text>
        <Text style={[type.tiny, styles.center]}>{sub}</Text>
      </View>
      <Pressable
        onPress={() => onChange(shiftDay(day, 1))}
        disabled={isToday}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Hari berikutnya"
        accessibilityState={{ disabled: isToday }}
        style={[styles.btn, isToday && styles.off]}
      >
        <Ionicons name="chevron-forward" size={20} color={colors.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.card, padding: 8 },
  btn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
});
