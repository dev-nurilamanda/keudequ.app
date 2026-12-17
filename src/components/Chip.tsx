import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.label, selected && styles.labelOn]}>{label}</Text>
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
  row: { gap: spacing.sm, paddingHorizontal: spacing.md },
  chip: {
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.sm - 1,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  chipOn: { backgroundColor: colors.primary },
  label: { ...typography.caption, fontSize: 14, fontWeight: '600', color: colors.label },
  labelOn: { color: '#fff' },
});
