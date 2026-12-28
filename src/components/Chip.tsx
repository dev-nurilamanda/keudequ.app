import { ScrollView, StyleSheet, Text } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

/** onCard: chip di dalam kartu putih memakai latar abu supaya tetap terlihat. */
export function Chip({ label, selected, onPress, onCard }: { label: string; selected: boolean; onPress: () => void; onCard?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, onCard && { backgroundColor: colors.field }, selected && styles.chipOn]}
    >
      <Text style={font(600, 13, selected ? '#FFFFFF' : colors.ink)}>{label}</Text>
    </Pressable>
  );
}

/** Baris chip yang bisa digeser horizontal. `null` = "Semua". */
export function ChipRow({
  items,
  value,
  onChange,
  allLabel = 'Semua',
}: {
  items: string[];
  value: string | null;
  onChange: (v: string | null) => void;
  allLabel?: string | false;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {allLabel !== false ? <Chip label={allLabel} selected={value === null} onPress={() => onChange(null)} /> : null}
      {items.map((c) => (
        <Chip key={c} label={c} selected={value === c} onPress={() => onChange(value === c && allLabel !== false ? null : c)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: 16 },
  chip: { height: 36, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.ink },
});
