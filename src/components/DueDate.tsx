import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { shiftMonth } from '../lib/day';
import { dueText, monthWeeks } from '../lib/due';
import { formatDay } from '../lib/reports';
import { colors, font } from '../theme';
import { BottomPanel } from './BottomPanel';
import { PillButton } from './PillButton';
import { Pressable } from './Pressable';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });

/** Kalender satu bulan dengan nama harinya. Hari yang sudah lewat tidak bisa dipilih; ketuk lagi = batal dipilih. */
export function Calendar({ today, value, onChange }: { today: string; value: string; onChange: (day: string) => void }) {
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const first = month <= today.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  return (
    <View>
      <View style={styles.nav}>
        <Text style={[font(700, 16), styles.flex]}>{MONTH.format(new Date(y, m - 1, 1))}</Text>
        <Pressable onPress={() => setMonth(shiftMonth(month, -1))} disabled={first} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bulan sebelumnya">
          <Ionicons name="chevron-back" size={22} color={first ? colors.line : colors.ink} />
        </Pressable>
        <Pressable onPress={() => setMonth(shiftMonth(month, 1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bulan berikutnya">
          <Ionicons name="chevron-forward" size={22} color={colors.ink} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {DAYS.map((d) => (
          <Text key={d} style={[font(600, 12.5, d === 'Min' ? colors.loss : colors.muted), styles.head]}>{d}</Text>
        ))}
      </View>
      {monthWeeks(month).map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((d, i) => {
            if (!d) return <View key={i} style={styles.cell} />;
            const past = d < today;
            const on = d === value;
            return (
              <Pressable key={i} disabled={past} onPress={() => onChange(on ? '' : d)} accessibilityRole="button" accessibilityLabel={formatDay(d)} accessibilityState={{ selected: on, disabled: past }} style={styles.cell}>
                <View style={[styles.dot, d === today && styles.today, on && styles.on]}>
                  <Text style={font(on || d === today ? 800 : 500, 15.5, on ? '#FFFFFF' : past ? colors.faint : i === 6 ? colors.loss : colors.ink)}>{Number(d.slice(8))}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Isi kanan baris "Jatuh tempo": "Rab, 13 Jan" dan "8 hari lagi". */
function DueValue({ today, value }: { today: string; value: string }) {
  return (
    <View style={styles.value}>
      <Text style={font(value ? 700 : 500, 15, value ? colors.ink : colors.muted)}>{value ? formatDay(value) : 'Opsional'}</Text>
      {value ? <Text style={font(500, 12, colors.muted)}>{dueText(today, value)}</Text> : null}
    </View>
  );
}

/** Baris di Pembayaran; kalendernya lembar dari bawah (DueSheet). */
export function DueRow({ today, value, onPress }: { today: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Jatuh tempo: ${value ? formatDay(value) : 'belum dipilih'}`} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <Text style={font(600, 15)}>Jatuh tempo</Text>
      <DueValue today={today} value={value} />
      <Ionicons name="calendar-outline" size={20} color={colors.muted} />
    </Pressable>
  );
}

/** Di dalam lembar (Pilihan lain): kalendernya melebar di tempat, tanpa pop-up kedua. */
export function DueInline({ today, value, onChange }: { today: string; value: string; onChange: (day: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.inline}>
      <Pressable onPress={() => {
        Keyboard.dismiss(); // papan ketik tidak menutupi pilihannya
        setOpen(!open);
      }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Jatuh tempo: ${value ? formatDay(value) : 'belum dipilih'}`} style={[styles.row, styles.inlineRow]}>
        <Text style={font(600, 15)}>Jatuh tempo</Text>
        <DueValue today={today} value={value} />
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={styles.inlineBody}>
          <Calendar
            today={today}
            value={value}
            onChange={(d) => {
              onChange(d);
              if (d) setOpen(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

export function DueSheet({ today, value, onPick, onClose }: { today: string; value: string; onPick: (day: string) => void; onClose: () => void }) {
  const [sel, setSel] = useState(value);
  return (
    <BottomPanel
      title="Jatuh tempo"
      onClose={onClose}
      footer={<PillButton title={sel ? `Pilih ${formatDay(sel)}` : value ? 'Tanpa jatuh tempo' : 'Pilih tanggal'} disabled={!sel && !value} onPress={() => onPick(sel)} style={styles.button} />}
    >
      <View style={styles.sheet}>
        <Calendar today={today} value={sel} onChange={setSel} />
        <Text style={[font(600, 14, sel ? colors.profit : colors.muted), styles.note]}>{sel ? `${formatDay(sel)} · ${dueText(today, sel)}` : `Hari ini ${formatDay(today)}`}</Text>
      </View>
    </BottomPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingHorizontal: 10, paddingBottom: 8 },
  week: { flexDirection: 'row' },
  head: { flex: 1, textAlign: 'center', paddingVertical: 6 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  dot: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.5, borderColor: colors.ink },
  on: { backgroundColor: colors.ink },
  sheet: { paddingHorizontal: 12 },
  note: { textAlign: 'center', paddingTop: 8, paddingBottom: 12 },
  button: { marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 60, paddingVertical: 8 },
  value: { flex: 1, alignItems: 'flex-end' },
  inline: { backgroundColor: colors.field, borderRadius: 25, overflow: 'hidden', marginHorizontal: 16 },
  inlineRow: { minHeight: 54, paddingHorizontal: 18 },
  inlineBody: { paddingHorizontal: 6, paddingTop: 6, paddingBottom: 10 },
});
