import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font, pressedBg, pressedScale } from '../theme';
import { Pressable } from './Pressable';

/** Kalkulator kembalian di samping Pelunasan dan Catat transaksi. Angkanya = hitungan yang belum dicatat. */
export function CalculatorButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={count ? `Kalkulator kembalian, ${count} belum dicatat` : 'Kalkulator kembalian'}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: pressedBg(colors.field), ...pressedScale }]}
      >
        <Ionicons name="calculator-outline" size={24} color={colors.ink} />
      </Pressable>
      {count ? (
        <View style={styles.badge} pointerEvents="none">
          <Text style={font(800, 11.5)}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
});
