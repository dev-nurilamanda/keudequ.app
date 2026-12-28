import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { PillButton } from '../components/PillButton';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { TextField } from '../components/TextField';
import { calendarKey, fromDayKey, shiftDay } from '../lib/day';
import { dueState, MAX_NOTE, type Note } from '../lib/notes';
import { addNote, setNoteDone, useNotes } from '../lib/noteStore';
import { formatDay } from '../lib/reports';
import { colors, font, type } from '../theme';

const fail = (e: Error) => Alert.alert('Gagal menyimpan', e.message);
const withYear = (day: string) => `${formatDay(day)} ${day.slice(0, 4)}`;

/** Lainnya → Pengingat (pemilik, Nuril 28 Des). Lencana hilang hanya lewat tombol Selesai. */
export function NotesScreen({ bizId, open, error, onBack }: { bizId: string; open: Note[] | null; error: string; onBack: () => void }) {
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const done = useNotes(bizId, 'done', true);
  const today = calendarKey(new Date());
  const problem = error || done.error;

  return (
    <Screen title="Pengingat" onBack={onBack} aside={<RoundButton name="add" label="Tambah pengingat" onPress={() => setAdding(true)} />}>
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]} showsVerticalScrollIndicator={false}>
            {problem ? <Text style={[font(600, 13, colors.loss), styles.side]}>Data gagal dimuat: {problem}</Text> : null}
            {open?.length ? (
              <>
                <Text style={[type.section, styles.side]}>Belum selesai</Text>
                {open.map((n) => (
                  <NoteCard key={n.id} note={n} today={today} onDone={() => setNoteDone(bizId, n.id, true).catch(fail)} />
                ))}
              </>
            ) : open ? (
              <Card style={styles.empty}>
                <Ionicons name="notifications-outline" size={26} color={colors.muted} />
                <Text style={font(700, 15)}>Tidak ada pengingat</Text>
                <Text style={[type.caption, styles.center]}>Tekan + untuk mencatat yang harus diingat, misalnya kembalian yang kurang.</Text>
              </Card>
            ) : null}

            {done.notes?.length ? (
              <>
                <Pressable
                  onPress={() => setShowDone((s) => !s)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDone }}
                  style={({ pressed }) => [styles.toggle, pressed && { backgroundColor: colors.pressed }]}
                >
                  <Text style={font(600, 13.5, colors.muted)}>Sudah selesai</Text>
                  <Ionicons name={showDone ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                </Pressable>
                {showDone ? (
                  <Card>
                    {done.notes.map((n, i) => (
                      <View key={n.id}>
                        {i ? <Divider /> : null}
                        <View style={styles.doneRow}>
                          <View style={styles.flex}>
                            <Text style={font(600, 14.5)}>{n.text}</Text>
                            <Text style={type.caption}>Selesai {formatDay(calendarKey(new Date(n.doneAt)))}</Text>
                          </View>
                          <Pressable
                            onPress={() => setNoteDone(bizId, n.id, false).catch(fail)}
                            accessibilityRole="button"
                            accessibilityLabel={`Kembalikan ${n.text}`}
                            style={({ pressed }) => [styles.undo, pressed && { backgroundColor: colors.pressed }]}
                          >
                            <Text style={font(700, 13)}>Kembalikan</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </Card>
                ) : null}
              </>
            ) : null}
          </ScrollView>
        )}
      </BottomEdge>
      {adding ? <AddSheet bizId={bizId} today={today} onClose={() => setAdding(false)} /> : null}
    </Screen>
  );
}

function NoteCard({ note, today, onDone }: { note: Note; today: string; onDone: () => void }) {
  const state = dueState(note.due, today);
  const due = state === 'today' ? 'Berakhir hari ini' : `${state === 'late' ? 'Lewat' : 'Berakhir'} ${formatDay(note.due)}`;
  return (
    <Card style={styles.note}>
      <View style={styles.dates}>
        <Text style={type.caption}>Dicatat {formatDay(calendarKey(new Date(note.at)))}</Text>
        <Text style={state === 'later' ? type.caption : font(700, 12.5, colors.loss)}>{due}</Text>
      </View>
      <Text style={[font(600, 15), styles.text]}>{note.text}</Text>
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={`Selesai: ${note.text}`}
        style={({ pressed }) => [styles.done, pressed && { backgroundColor: colors.pressed }]}
      >
        <Ionicons name="checkmark" size={18} color={colors.ink} />
        <Text style={font(700, 14)}>Selesai</Text>
      </Pressable>
    </Card>
  );
}

function AddSheet({ bizId, today, onClose }: { bizId: string; today: string; onClose: () => void }) {
  const [text, setText] = useState('');
  const [due, setDue] = useState(shiftDay(today, 1));
  const save = () => {
    addNote(bizId, text, due).catch(fail);
    onClose();
  };
  return (
    <BottomSheet visible title="Tambah pengingat" onClose={onClose} footer={<PillButton title="Simpan pengingat" onPress={save} disabled={!text.trim()} />}>
      <Card>
        <View style={styles.row}>
          <Text style={font(600, 15)}>Tanggal dicatat</Text>
          <Text style={font(600, 15, colors.muted)}>{withYear(today)}</Text>
        </View>
        <Divider />
        <View style={styles.field}>
          <TextField label="Catatan" tone="field" value={text} onChangeText={setText} maxLength={MAX_NOTE} multiline autoFocus placeholder="Mis. kembalian kurang 1.000" style={styles.area} />
        </View>
        <Divider />
        <Pressable
          onPress={() =>
            DateTimePickerAndroid.open({
              value: fromDayKey(due),
              mode: 'date',
              minimumDate: fromDayKey(today),
              onChange: (e, d) => {
                if (e.type === 'set' && d) setDue(calendarKey(d));
              },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Berakhir ${withYear(due)}, ketuk untuk memilih tanggal`}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
        >
          <Text style={font(600, 15)}>Berakhir</Text>
          <View style={styles.value}>
            <Text style={font(700, 15)}>{withYear(due)}</Text>
            <Ionicons name="chevron-expand" size={20} color={colors.muted} />
          </View>
        </Pressable>
      </Card>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, gap: 12 },
  side: { marginHorizontal: 16 },
  center: { textAlign: 'center' },
  flex: { flex: 1, gap: 2 },
  empty: { alignItems: 'center', gap: 6, padding: 28 },
  note: { padding: 16, gap: 10 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  text: { lineHeight: 21 },
  done: { height: 46, borderRadius: 23, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  toggle: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, paddingHorizontal: 18, borderRadius: 22 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  undo: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.field, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 58, paddingHorizontal: 16 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  field: { paddingHorizontal: 12, paddingVertical: 14 },
  // Kira-kira 1 cm di layar HP (160 dp = 1 inci), permintaan Nuril.
  area: { height: 63, borderRadius: 20, paddingTop: 11, paddingBottom: 11, textAlignVertical: 'top' },
});
