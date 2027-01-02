import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PickSection, sourceChoices } from '../lib/search';
import { colors, font, pressedScale, radius, type } from '../theme';
import { Pressable } from './Pressable';
import { RoundButton } from './RoundButton';

type Choice = ReturnType<typeof sourceChoices>[number];

/** Langkah pertama memilih produk: dari sumber modal mana (Nuril 2 Jan). `onMove` hanya untuk pemilik. */
export function SourcePicker({ choices, onPick, onMove }: { choices: Choice[]; onPick: (key: string) => void; onMove?: (i: number, by: -1 | 1) => void }) {
  const [sorting, setSorting] = useState(false);
  // Semua kartu setinggi yang tertinggi (keterangannya bisa satu atau dua baris).
  const [tall, setTall] = useState(0);
  return (
    <View style={styles.body}>
      <View style={styles.ask}>
        <Text style={font(800, 17)}>Sumber modal</Text>
        {onMove ? (
          <Pressable onPress={() => setSorting((v) => !v)} hitSlop={14} accessibilityRole="button">
            <Text style={font(700, 14.5, colors.profit)}>{sorting ? 'Selesai' : 'Atur urutan'}</Text>
          </Pressable>
        ) : null}
      </View>
      {choices.map((k, i) => (
        <Pressable
          key={k.key}
          disabled={sorting}
          onPress={() => onPick(k.key)}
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
          {sorting && onMove ? (
            ([-1, 1] as const).map((by) => {
              const off = by < 0 ? i === 0 : i === choices.length - 1;
              return <RoundButton key={by} name={by < 0 ? 'arrow-up' : 'arrow-down'} label={`${by < 0 ? 'Naikkan' : 'Turunkan'} ${k.label}`} bg={colors.background} color={off ? colors.line : colors.ink} onPress={() => (off ? undefined : onMove(i, by))} />;
            })
          ) : (
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** Judul bagian daftar produk: kategori (besar) atau judul biasa. */
export function PickSectionTitle({ section }: { section: PickSection<unknown> }) {
  return <Text style={section.kind ? [font(800, 16), styles.head] : [type.section, styles.plain]} accessibilityRole="header">{section.title}</Text>;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 },
  ask: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 92, padding: 18, borderRadius: radius.card, backgroundColor: colors.card },
  icon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  text: { flex: 1, gap: 3 },
  plain: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  head: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
});
