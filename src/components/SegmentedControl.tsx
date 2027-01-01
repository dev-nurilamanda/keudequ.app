import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  compact?: boolean;
};

/**
 * Pilihan pil dalam wadah putih; yang aktif hitam (desain "Tunai | BSI | Utang").
 * Lebih dari 3 pilihan otomatis turun ke baris berikutnya (banyak akun pembayaran).
 */
export function SegmentedControl<T extends string>({ options, value, onChange, compact }: Props<T>) {
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.item, options.length > 3 && styles.itemWrap, compact && styles.compact, on && styles.itemOn]}
          >
            <Text style={font(700, 14, on ? '#FFFFFF' : colors.ink)} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.card, borderRadius: 28, padding: 4, gap: 2 },
  item: { flexGrow: 1, flexBasis: 0, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  compact: { height: 40 },
  itemWrap: { flexBasis: '31%' },
  itemOn: { backgroundColor: colors.ink },
});
