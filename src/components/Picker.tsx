import { Ionicons } from '@expo/vector-icons';
import { forwardRef, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

/** Baris pilihan di kartu: label kiri, nilai tebal + ⌃⌄ kanan (desain form produk). */
/** Instans View yang bisa diukur (measureInWindow). */
export type ViewHandle = ComponentRef<typeof View>;

export const PickerRow = forwardRef<ViewHandle, { label: string; value: string; placeholder?: string; /** Belum diisi padahal wajib. */ error?: string; onPress: () => void }>(
  function PickerRow({ label, value, placeholder = 'Pilih', error, onPress }, ref) {
    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value || 'belum dipilih'}${error ? `. ${error}` : ''}`}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
      >
        <Text style={[font(500, 16), styles.label]}>{label}</Text>
        <Text style={font(700, 16, error ? colors.loss : value ? colors.ink : colors.muted)} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-expand" size={20} color={colors.muted} />
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, minHeight: 56 },
  label: { flex: 1 },
});
