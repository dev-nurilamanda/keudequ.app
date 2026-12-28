import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';
import { Divider } from './Card';

export type SelectOption = { value: string; title: string; sub?: string; right?: string };

type Props = {
  label: string;
  options: SelectOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/**
 * Dropdown umum (pola WalletSelect): satu baris "Label · pilihan ⇕", daftar terbuka TEPAT di bawahnya.
 * Dipakai untuk akun non-tunai di Pembayaran dan pilihan Diskon.
 */
export function Select({ label, options, value, onChange, placeholder = 'Pilih' }: Props) {
  const [open, setOpen] = useState(false);
  const sel = options.find((o) => o.value === value);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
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
        <Ionicons name={open ? 'chevron-up' : 'chevron-expand'} size={20} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={styles.list} accessibilityRole="radiogroup">
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <View key={o.value}>
                {i ? <Divider /> : null}
                <Pressable
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                >
                  <View style={styles.flex}>
                    <Text style={font(on ? 700 : 500, 15)} numberOfLines={1}>{o.title}</Text>
                    {o.sub ? <Text style={font(500, 12, colors.muted)}>{o.sub}</Text> : null}
                  </View>
                  {o.right ? <Text style={font(700, 14.5)}>{o.right}</Text> : null}
                  <View style={styles.check}>
                    {on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 60, paddingVertical: 10 },
  value: { flex: 1, alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.pressed },
  list: { backgroundColor: colors.field, marginHorizontal: 12, marginBottom: 12, borderRadius: 20, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52 },
  flex: { flex: 1 },
  check: { width: 20, alignItems: 'center' },
});
