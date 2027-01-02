import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useMenu, type MenuItem } from './PopMenu';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

export type SelectOption = MenuItem;

type Props = {
  label: string;
  options: SelectOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/**
 * Dropdown umum (pola WalletSelect): satu baris "Label · pilihan ⇕", daftarnya naik dari bawah (PopMenu).
 * Dipakai untuk akun non-tunai di Pembayaran dan pilihan Diskon.
 */
export function Select({ label, options, value, onChange, placeholder = 'Pilih' }: Props) {
  const menu = useMenu();
  const sel = options.find((o) => o.value === value);
  return (
    <Pressable
      onPress={() => menu({ title: label, items: options, value, onPick: onChange })}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${sel?.title ?? placeholder}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={font(600, 15)}>{label}</Text>
      <View style={styles.value}>
        <Text style={font(sel ? 700 : 500, 15, sel ? colors.ink : colors.muted)} numberOfLines={1}>
          {sel?.title ?? placeholder}
        </Text>
        {sel?.sub ? <Text style={font(500, 12, colors.muted)}>{sel.sub}</Text> : null}
      </View>
      <Ionicons name="chevron-expand" size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 60, paddingVertical: 10 },
  value: { flex: 1, alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.pressed },
});
