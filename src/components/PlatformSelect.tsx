import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text } from 'react-native';
import { useMenu } from './PopMenu';
import { Pressable } from './Pressable';
import { findPlatform, searchPlatforms, type PlatformKind } from '../lib/platforms';
import { colors, font } from '../theme';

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
  const menu = useMenu();
  const search = (q: string) => {
    const typed = q.trim();
    return {
      items: searchPlatforms(q).filter((p) => p.kind === kind).map((p) => ({ value: p.name, title: p.name })),
      custom: typed && !findPlatform(typed) ? typed : undefined,
    };
  };
  return (
    <Pressable
      onPress={() => menu({ title: label, items: [], value, onPick: onChange, search })}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || 'pilih'}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={font(500, 15)}>{label}</Text>
      <Text style={[font(value ? 700 : 500, 15, value ? colors.ink : colors.muted), styles.value]} numberOfLines={1}>
        {value || (kind === 'bank' ? 'Pilih bank' : 'Pilih e-wallet')}
      </Text>
      <Ionicons name="chevron-expand" size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  value: { flex: 1, textAlign: 'right' },
  pressed: { backgroundColor: colors.pressed },
});
