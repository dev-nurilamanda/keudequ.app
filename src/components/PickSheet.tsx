import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, type } from '../theme';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { RoundButton } from './RoundButton';

type Props = {
  title: string;
  options: readonly string[];
  value: string;
  onPick: (v: string) => void;
  onClose: () => void;
  /** Ada = tampilkan isian "… baru" dengan tombol +. Pilihan baru langsung terpilih. */
  addPlaceholder?: string;
  onAdd?: (typed: string) => void;
};

/**
 * Lembar pilih dari bawah (desain docs/design/form-produk): semua pilihan sebagai pill yang turun baris,
 * terpilih hitam + ✓, isian "baru" di bawahnya. Digambar DI DALAM layar form (bukan Modal kedua:
 * Modal bertumpuk di Android rawan tidak muncul), jadi ikut naik bersama keyboard.
 */
export function PickSheet({ title, options, value, onPick, onClose, addPlaceholder, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const [draft, setDraft] = useState('');
  const y = useRef(new Animated.Value(500)).current;
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [y]);

  const add = () => {
    if (!draft.trim() || !onAdd) return;
    onAdd(draft);
    setDraft('');
  };

  return (
    // KeyboardAvoidingView sendiri: mengukur tumpang-tindih dengan keyboard dari bingkainya sendiri,
    // jadi lembar tetap di atas keyboard apa pun yang dilakukan layar di belakangnya.
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup pilihan" />
      <Animated.View style={[styles.panel, { paddingBottom: kb ? 10 : insets.bottom + 16, transform: [{ translateY: y }] }]}>
        <View style={styles.header}>
          <Text style={[type.sheetTitle, styles.flex]} accessibilityRole="header">{title}</Text>
          <RoundButton name="close" label="Tutup" onPress={onClose} />
        </View>
        <View style={styles.card}>
          <ScrollView style={styles.list} contentContainerStyle={styles.pills} keyboardShouldPersistTaps="handled">
            {options.map((o) => {
              const on = o === value;
              return (
                <Pressable
                  key={o}
                  onPress={() => onPick(o)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.pill, on && styles.pillOn, pressed && !on && styles.pillPressed]}
                >
                  {on ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
                  <Text style={font(600, 15, on ? '#FFFFFF' : colors.ink)} numberOfLines={1}>{o}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        {onAdd ? (
          <>
            <View style={styles.addRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={addPlaceholder}
                placeholderTextColor={colors.muted}
                maxLength={40}
                returnKeyType="done"
                onSubmitEditing={add}
                style={[font(500, 15), styles.addInput]}
              />
              <Pressable
                onPress={add}
                accessibilityRole="button"
                accessibilityLabel={`Tambah ${addPlaceholder?.toLowerCase() ?? ''}`}
                style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.75 }]}
              >
                <Ionicons name="add" size={26} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={[type.caption, styles.hint]}>Ketuk untuk memilih. {addPlaceholder} langsung terpilih.</Text>
          </>
        ) : null}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  flex: { flex: 1 },
  panel: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: 20,
    paddingHorizontal: 16,
    gap: 12,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 4 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, flexShrink: 1 },
  list: { flexGrow: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 21, backgroundColor: colors.field, maxWidth: '100%' },
  pillOn: { backgroundColor: colors.ink },
  pillPressed: { backgroundColor: '#E2E6E9' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addInput: { flex: 1, height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 18, paddingVertical: 0 },
  addButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  hint: { paddingHorizontal: 6 },
});
