import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { calendarKey, fromDayKey, shiftDay } from '../lib/day';
import { formatDay } from '../lib/reports';
import { colors, font } from '../theme';

/**
 * ‹ Jum, 25 Des › di kanan atas Penjualan dan Laporan. › mati di hari ini (tidak ada catatan masa depan).
 * Ketuk tanggal → kalender Android untuk melompat ke tanggal mana pun (paling akhir hari ini).
 */
export function DayPicker({ day, today, onChange, dark }: { day: string; today: string; onChange: (day: string) => void; dark?: boolean }) {
  const isToday = day >= today;
  const ink = dark ? '#FFFFFF' : colors.ink;
  const off = dark ? 'rgba(255,255,255,0.3)' : '#B9C0C6';
  return (
    <View style={styles.row}>
      <Pressable onPress={() => onChange(shiftDay(day, -1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hari sebelumnya">
        <Ionicons name="chevron-back" size={20} color={ink} />
      </Pressable>
      <Pressable
        onPress={() =>
          DateTimePickerAndroid.open({
            value: fromDayKey(day),
            mode: 'date',
            maximumDate: fromDayKey(today),
            onChange: (e, d) => {
              if (e.type === 'set' && d) onChange(calendarKey(d));
            },
          })
        }
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${formatDay(day)}, ketuk untuk memilih tanggal`}
      >
        <Text style={[font(600, 13.5, ink), styles.date, { textDecorationColor: off }]} accessibilityLiveRegion="polite">{formatDay(day)}</Text>
      </Pressable>
      <Pressable
        onPress={() => onChange(shiftDay(day, 1))}
        disabled={isToday}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Hari berikutnya"
        accessibilityState={{ disabled: isToday }}
      >
        <Ionicons name="chevron-forward" size={20} color={isToday ? off : ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { textDecorationLine: 'underline' },
});
