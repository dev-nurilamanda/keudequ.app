import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { DayLock } from '../lib/closing';
import { formatDay, monthOf } from '../lib/reports';
import { colors, font, type } from '../theme';
import { Card, Divider } from './Card';
import { Pressable } from './Pressable';

type Props = { title: string; /** Hari transaksi yang dibatalkan. */ day: string; today: string; value: string; onChange: (day: string) => void; lock: DayLock; hints: { day: string; today: string } };

/** Batal dan catatan penggantinya: masuk hari transaksi, atau hari ini (Nuril 1 Jan). */
export function DayChoice({ title, day, today, value, onChange, lock, hints }: Props) {
  const why = lock === 'locked' ? `Laba ${monthOf(day)} sudah dibagi, jadi tidak berubah lagi.` : lock === 'unsure' ? 'Sambungkan internet dulu untuk memilih hari ini.' : null;
  const rows = [
    { day, name: formatDay(day), hint: why ?? hints.day, off: lock !== 'open' },
    { day: today, name: `Hari ini, ${formatDay(today)}`, hint: hints.today, off: false },
  ];
  return (
    <Card>
      <Text style={[type.caption, styles.title]}>{title}</Text>
      <View accessibilityRole="radiogroup">
        {rows.map((r, i) => {
          const on = r.day === value;
          return (
            <View key={r.day}>
              {i ? <Divider /> : null}
              <Pressable
                onPress={() => onChange(r.day)}
                disabled={r.off}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: r.off }}
                accessibilityLabel={`${r.name}. ${r.hint}`}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
              >
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={r.off ? colors.faint : colors.ink} />
                <View style={styles.text}>
                  <Text style={font(700, 15, r.off ? colors.faint : colors.ink)}>{r.name}</Text>
                  <Text style={type.caption}>{r.hint}</Text>
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 2 },
});
