import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Divider } from '../components/Card';
import { customPlatform, findPlatform, norm, searchPlatforms, type Platform } from '../lib/platforms';
import { colors, font, radius, type } from '../theme';

const NONE: Platform[] = [];

type Props = {
  value: Platform | null;
  /** Pilihan tambahan paling atas (QRIS, hanya untuk tujuan transfer). */
  extra?: Platform[];
  /** Kalimat di atas kolom cari: yang dipilih ini tujuan atau asal uang. */
  hint: string;
  onPick: (p: Platform) => void;
};

/**
 * Halaman pertama Transfer & Tarik tunai (Nuril 2 Jan): cari, lalu QRIS, E-wallet, dan Bank dengan nama lengkap
 * (tanpa logo, keputusan Nuril). Ketuk satu = lanjut ke halaman nominal.
 */
export function PlatformList({ value, extra = NONE, hint, onPick }: Props) {
  const [q, setQ] = useState('');

  const found = useMemo(() => searchPlatforms(q), [q]);
  const sections = [
    { title: '', data: searchPlatforms(q, extra) },
    { title: 'E-wallet', data: found.filter((p) => p.kind === 'ewallet') },
    { title: 'Bank', data: found.filter((p) => p.kind === 'bank') },
  ].filter((s) => s.data.length);
  const typed = q.trim();
  // "Pakai …" hanya untuk nama yang benar-benar tidak ada di daftar resmi (cegah "Bank Syariah Indonesia" ganda).
  const exact = !!findPlatform(typed) || extra.some((p) => norm(p.name) === norm(typed));

  const row = (p: Platform, i: number) => {
    const on = !!value && value.name === p.name;
    return (
      <View key={p.name}>
        {i ? <Divider /> : null}
        <Pressable
          onPress={() => onPick(p)}
          accessibilityRole="radio"
          accessibilityState={{ selected: on }}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={[font(on ? 600 : 500, 15), styles.flex]} numberOfLines={1}>{p.name}</Text>
          {on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <Text style={[font(600, 14, colors.muted), styles.hint]}>{hint}</Text>
      <View style={styles.search}>
        <Ionicons name="search" size={19} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={extra.length ? 'Cari QRIS, bank, atau e-wallet' : 'Cari bank atau e-wallet'}
          placeholderTextColor={colors.muted}
          maxLength={40}
          returnKeyType="done"
          style={[font(500, 15), styles.flex, styles.searchInput]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.listBody} keyboardShouldPersistTaps="handled">
        {typed && !exact ? (
          <View style={styles.card}>
            <Pressable onPress={() => onPick(customPlatform(typed))} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <Text style={[font(600, 15), styles.flex]} numberOfLines={1}>Pakai “{typed}”</Text>
              <Ionicons name="add" size={20} color={colors.ink} />
            </Pressable>
          </View>
        ) : null}
        {sections.map((s) => (
          <View key={s.title} style={styles.section}>
            {s.title ? <Text style={[type.section, styles.sectionTitle]}>{s.title}</Text> : null}
            <View style={styles.card}>{s.data.map(row)}</View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, gap: 8 },
  flex: { flex: 1 },
  hint: { paddingHorizontal: 16, paddingTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, backgroundColor: colors.card, paddingHorizontal: 18 },
  searchInput: { paddingVertical: 0, height: 50 },
  listBody: { gap: 4, paddingBottom: 8 },
  section: { gap: 8, paddingTop: 6 },
  sectionTitle: { paddingHorizontal: 16 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 54 },
  pressed: { backgroundColor: colors.pressed },
});
