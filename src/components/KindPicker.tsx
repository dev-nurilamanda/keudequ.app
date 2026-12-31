import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { kindOf, type kindChoices, type PickSection } from '../lib/search';
import { colors, font, pressedScale, radius, type } from '../theme';
import { Pressable } from './Pressable';

type Choice = ReturnType<typeof kindChoices>[number];

/** Langkah pertama memilih produk: Produk Digital atau Produk Fisik (lihat KINDS). */
export function KindPicker({ choices, onPick }: { choices: Choice[]; onPick: (t: Choice['type']) => void }) {
  // Semua kartu setinggi yang tertinggi (keterangannya bisa satu atau dua baris).
  const [tall, setTall] = useState(0);
  return (
    <View style={styles.body}>
      <Text style={[font(800, 17), styles.ask]}>Jenis produk</Text>
      {choices.map((k) => (
        <Pressable
          key={k.type}
          onPress={() => onPick(k.type)}
          onLayout={(e) => {
            const h = Math.ceil(e.nativeEvent.layout.height);
            setTall((t) => Math.max(t, h));
          }}
          accessibilityRole="button"
          accessibilityLabel={`${k.label}: ${k.cats.join(', ')}`}
          style={({ pressed }) => [styles.card, !!tall && { minHeight: tall }, pressed && [{ backgroundColor: colors.pressed }, pressedScale]]}
        >
          <View style={styles.icon}>
            <Ionicons name={k.icon} size={24} color={colors.ink} />
          </View>
          <View style={styles.text}>
            <Text style={font(800, 17)}>{k.label}</Text>
            <Text style={type.caption} numberOfLines={2}>{k.cats.join(', ')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}

/** Judul bagian daftar produk: kategori + tanda jenisnya, atau judul biasa. */
export function PickSectionTitle({ section }: { section: PickSection<unknown> }) {
  if (!section.kind) return <Text style={[type.section, styles.plain]}>{section.title}</Text>;
  const k = kindOf(section.kind);
  return (
    <View style={styles.head}>
      <Text style={[font(800, 16), styles.title]} numberOfLines={1} accessibilityRole="header">{section.title}</Text>
      <Ionicons name={k.icon} size={15} color={colors.muted} />
      <Text style={font(600, 13, colors.muted)}>{k.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 },
  ask: { paddingLeft: 4 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 92, padding: 18, borderRadius: radius.card, backgroundColor: colors.card },
  icon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  text: { flex: 1, gap: 3 },
  plain: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
  title: { flex: 1 },
});
