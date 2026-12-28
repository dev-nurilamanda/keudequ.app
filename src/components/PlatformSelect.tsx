import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import { findPlatform, searchPlatforms, type PlatformKind } from '../lib/platforms';
import { colors, font } from '../theme';
import { Divider } from './Card';

type Props = {
  label: string;
  kind: PlatformKind;
  value: string;
  onChange: (name: string) => void;
};

/**
 * Dropdown nama bank / e-wallet dari daftar RESMI (keputusan Nuril 20 Des: serasikan penulisan,
 * cegah salah ketik). Bisa dicari ("bsi", "rakyat"). Bila tidak ada di daftar (mis. BPR setempat),
 * baru boleh "Pakai nama ini".
 */
export function PlatformSelect({ label, kind, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = searchPlatforms(q).filter((p) => p.kind === kind);
  const typed = q.trim();
  const known = findPlatform(typed);
  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setQ('');
  };
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}: ${value || 'pilih'}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={font(500, 15)}>{label}</Text>
        <Text style={[font(value ? 700 : 500, 15, value ? colors.ink : colors.muted), styles.value]} numberOfLines={1}>
          {value || (kind === 'bank' ? 'Pilih bank' : 'Pilih e-wallet')}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-expand'} size={20} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={styles.list}>
          <View style={styles.search}>
            <Ionicons name="search" size={17} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Cari atau ketik nama lain"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              maxLength={40}
              style={[font(500, 15), styles.searchInput]}
            />
          </View>
          {list.map((p) => {
            const on = p.name === value;
            return (
              <View key={p.name}>
                <Divider />
                <Pressable
                  onPress={() => pick(p.name)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                >
                  <Text style={[font(on ? 700 : 500, 15), styles.flex]} numberOfLines={1}>{p.name}</Text>
                  {on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}
                </Pressable>
              </View>
            );
          })}
          {typed && !known ? (
            <>
              <Divider />
              <Pressable onPress={() => pick(typed)} accessibilityRole="button" style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                <Ionicons name="add" size={18} color={colors.ink} />
                <Text style={[font(600, 15), styles.flex]} numberOfLines={1}>Pakai “{typed}”</Text>
                <Text style={font(500, 12, colors.muted)}>tidak ada di daftar</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  value: { flex: 1, textAlign: 'right' },
  pressed: { backgroundColor: colors.pressed },
  list: { backgroundColor: colors.field, marginHorizontal: 12, marginBottom: 12, borderRadius: 20, overflow: 'hidden' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 48 },
  searchInput: { flex: 1, paddingVertical: 0 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 50 },
  flex: { flex: 1 },
});
