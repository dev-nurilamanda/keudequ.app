import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { formatNumber } from '../lib/format';
import { solve, sumText, type PadKey } from '../lib/keypad';
import { colors, font, pressedBg, pressedScale } from '../theme';

const KEYS: PadKey[] = ['1', '2', '3', 'del', '4', '5', '6', 'x', '7', '8', '9', '-', '000', '0', '=', '+'];
const FACE: Partial<Record<PadKey, string>> = { x: '×', '-': '−' };
const SAY: Partial<Record<PadKey, string>> = { del: 'Hapus satu angka', x: 'Kali', '-': 'Kurang', '+': 'Tambah', '=': 'Sama dengan' };
const OP = { bg: '#D9F7E9', pressed: '#BFE8D4' };

/** Keypad angka dengan tombol hitung di sisi kanan. Tahan ⌫ = kosongkan. */
export function Keypad({ onKey, height }: { onKey: (k: PadKey) => void; height: number }) {
  return (
    <View style={styles.pad}>
      {KEYS.map((k) => {
        const op = k === 'x' || k === '-' || k === '+';
        const bg = op ? OP.bg : k === '=' ? colors.ink : colors.card;
        return (
          <Pressable
            key={k}
            onPress={() => onKey(k)}
            onLongPress={k === 'del' ? () => onKey('clear') : undefined}
            accessibilityRole="button"
            accessibilityLabel={SAY[k] ?? k}
            style={({ pressed }) => [styles.key, { height, backgroundColor: bg }, pressed && [{ backgroundColor: op ? OP.pressed : pressedBg(bg) }, pressedScale]]}
          >
            {k === 'del' ? <Ionicons name="backspace-outline" size={22} color={colors.ink} /> : <Text style={font(700, 20, k === '=' ? '#FFFFFF' : colors.ink)}>{FACE[k] ?? k}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const PROBLEM = { open: 'lanjutkan', minus: 'hasilnya minus', big: 'terlalu besar' };

/** Bar hitam di atas keypad selama menghitung: "50.000 + 25.000 = 75.000". */
export function SumBar({ sum }: { sum: string }) {
  const { value, problem } = solve(sum);
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={[font(700, 16, colors.heroMuted), styles.sum]} numberOfLines={1} ellipsizeMode="head">{sumText(sum)}</Text>
      <Text style={font(problem ? 600 : 800, problem ? 14 : 18, !problem ? colors.mint : problem === 'open' ? colors.heroMuted : '#FF8A80')}>
        {problem ? PROBLEM[problem] : `= ${formatNumber(value)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  key: { flexGrow: 1, flexBasis: '22%', borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, borderRadius: 22, backgroundColor: colors.ink, paddingHorizontal: 18 },
  sum: { flex: 1 },
});
