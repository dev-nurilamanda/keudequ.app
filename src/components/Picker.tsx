import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font, radius } from '../theme';

/** Baris pilihan di kartu: label kiri, nilai tebal + ⌃⌄ kanan (desain form produk). */
/** Instans View yang bisa diukur (measureInWindow). */
export type ViewHandle = ComponentRef<typeof View>;

export const PickerRow = forwardRef<ViewHandle, { label: string; value: string; placeholder?: string; onPress: () => void }>(
  function PickerRow({ label, value, placeholder = 'Pilih', onPress }, ref) {
    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value || 'belum dipilih'}`}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.field }]}
      >
        <Text style={[font(500, 17), styles.label]}>{label}</Text>
        <Text style={font(700, 17, value ? colors.ink : colors.muted)} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-expand" size={20} color={colors.muted} />
      </Pressable>
    );
  },
);

/** Posisi menu dalam wadah form: di bawah baris, atau di atasnya bila ruang bawah tidak cukup. */
export type Anchor = { top: number } | { bottom: number };

type MenuProps = {
  anchor: Anchor;
  options: readonly string[];
  value: string;
  /** Label tampilan bila berbeda dari nilainya (mis. jenis produk). */
  labelOf?: (v: string) => string;
  onPick: (v: string) => void;
  onClose: () => void;
  /** Ada = tampilkan isian "… baru" dengan tombol +. */
  addPlaceholder?: string;
  onAdd?: (typed: string) => void;
};

export const MENU_ROW = 48;
/** Tinggi menu untuk menentukan muat di bawah atau tidak. */
export const menuHeight = (n: number, withAdd: boolean) => Math.min(n, 5.5) * MENU_ROW + (withAdd ? 68 : 0) + 16;

/**
 * Menu pilihan yang melayang di atas form (bukan Modal baru: Modal bertumpuk di Android rawan macet).
 * Ketuk di luar menu = tutup.
 */
export function PickerMenu({ anchor, options, value, labelOf = (v) => v, onPick, onClose, addPlaceholder, onAdd }: MenuProps) {
  const [draft, setDraft] = useState('');
  const add = () => {
    if (!draft.trim() || !onAdd) return;
    onAdd(draft);
    setDraft('');
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup pilihan" />
      <View style={[styles.menu, anchor]}>
        <ScrollView style={{ maxHeight: 5.5 * MENU_ROW }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
          {options.map((o) => {
            const on = o === value;
            return (
              <Pressable
                key={o}
                onPress={() => onPick(o)}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && !on && { backgroundColor: colors.field }]}
              >
                <Text style={[font(on ? 700 : 600, 17), styles.flex]} numberOfLines={1}>
                  {labelOf(o)}
                </Text>
                {on ? <Ionicons name="checkmark" size={22} color={colors.profit} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        {onAdd ? (
          <View style={styles.addRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={addPlaceholder}
              placeholderTextColor={colors.muted}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={add}
              style={[font(600, 16), styles.addInput]}
            />
            <Pressable
              onPress={add}
              accessibilityRole="button"
              accessibilityLabel={`Tambah ${addPlaceholder?.toLowerCase() ?? ''}`}
              style={({ pressed }) => [styles.addButton, (pressed || !draft.trim()) && { opacity: 0.6 }]}
            >
              <Ionicons name="add" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, minHeight: 56 },
  label: { flex: 1 },
  flex: { flex: 1 },
  menu: {
    position: 'absolute',
    right: 24,
    width: '64%',
    minWidth: 220,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: 8,
    gap: 8,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  option: { height: MENU_ROW, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 20 },
  optionOn: { backgroundColor: '#E3F6EC' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addInput: { flex: 1, height: 48, borderRadius: 24, backgroundColor: colors.field, paddingHorizontal: 16, paddingVertical: 0 },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
