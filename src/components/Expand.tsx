import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';
import { Pressable } from './Pressable';
import type { SelectOption } from './Select';

type Props = {
  label: string;
  options: SelectOption[];
  value?: string;
  onChange: (value: string) => void;
  /** Di dalam kotak abu-abu lain: tanpa kotak sendiri. */
  bare?: boolean;
  /** Daftarnya baru saja terbuka dan sudah punya tinggi: untuk menggulirnya ke tempat terlihat. */
  onOpened?: () => void;
};

/**
 * Dropdown yang melebar di tempat (Nuril 2 Jan): untuk isi lembar yang sudah berupa pop-up, supaya tidak muncul
 * pop-up kedua. Lembarnya ikut naik sendiri. Di halaman biasa tetap `Select`.
 */
export function Expand({ label, options, value, onChange, bare, onOpened }: Props) {
  const [open, setOpen] = useState(false);
  const sel = options.find((o) => o.value === value);
  return (
    <View style={!bare && styles.box}>
      <Pressable onPress={() => {
        Keyboard.dismiss(); // papan ketik tidak menutupi pilihannya
        setOpen(!open);
      }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${sel?.title ?? 'Pilih'}`} style={styles.head}>
        <Text style={font(600, 15)}>{label}</Text>
        <Text style={[font(sel ? 700 : 500, 15, sel ? colors.ink : colors.muted), styles.value]} numberOfLines={1}>{sel?.title ?? 'Pilih'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={colors.muted} />
      </Pressable>
      {open ? (
        <View accessibilityRole="radiogroup" onLayout={onOpened}>
          {options.map((o) => {
            const on = o.value === value;
            return (
              <Pressable
                key={o.value}
                onPress={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.pressed }]}
              >
                <Text style={[font(on ? 700 : 500, 15), styles.flex]} numberOfLines={1}>{o.title}</Text>
                {o.sub ? <Text style={font(500, 12.5, colors.muted)}>{o.sub}</Text> : null}
                <View style={styles.check}>{on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}</View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { backgroundColor: colors.field, borderRadius: 25, overflow: 'hidden', marginHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 18 },
  value: { flex: 1, textAlign: 'right' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: colors.line },
  check: { width: 20, alignItems: 'flex-end' },
});
