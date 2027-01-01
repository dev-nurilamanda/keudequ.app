import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Divider } from '../components/Card';
import { RoundButton } from '../components/RoundButton';
import { customPlatform, findPlatform, norm, searchPlatforms, type Platform } from '../lib/platforms';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { colors, font, radius, type } from '../theme';

const NONE: Platform[] = [];

type Props = {
  title: string;
  value: Platform | null;
  /** Pilihan tambahan paling atas (QRIS, hanya untuk tujuan transfer). */
  extra?: Platform[];
  onPick: (p: Platform) => void;
  onClose: () => void;
};

/**
 * Lembar "Pilih tujuan / asal uang": cari, lalu daftar E-wallet dan Bank dengan nama lengkap
 * (tanpa logo, keputusan Nuril). Digambar DI DALAM halaman Transfer, bukan Modal kedua
 * (Modal bertumpuk mencuri fokus dan menutup keyboard).
 */
export function PlatformSheet({ title, value, extra = NONE, onPick, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const [q, setQ] = useState('');
  const y = useRef(new Animated.Value(600)).current;
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [y]);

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
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup pilihan" />
      <Animated.View style={[styles.panel, { paddingBottom: kb ? 10 : insets.bottom + 16, transform: [{ translateY: y }] }]}>
        <View style={styles.header}>
          <Text style={[type.sheetTitle, styles.flex]} accessibilityRole="header">{title}</Text>
          <RoundButton name="close" label="Tutup" onPress={onClose} />
        </View>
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
        <ScrollView style={styles.list} contentContainerStyle={styles.listBody} keyboardShouldPersistTaps="handled">
          {typed && !exact ? (
            <View style={styles.card}>
              <Pressable onPress={() => onPick(customPlatform(typed))} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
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
    maxHeight: '88%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, backgroundColor: colors.card, paddingHorizontal: 18 },
  searchInput: { paddingVertical: 0, height: 50 },
  list: { flexGrow: 0 },
  listBody: { gap: 4, paddingBottom: 8 },
  section: { gap: 8, paddingTop: 6 },
  sectionTitle: { paddingHorizontal: 16 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 54 },
  pressed: { backgroundColor: colors.pressed },
});
