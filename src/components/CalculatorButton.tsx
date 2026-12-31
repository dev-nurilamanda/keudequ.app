import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';
import { RoundButton } from './RoundButton';

/** Kalkulator kembalian di kepala hitam Penjualan. Angkanya = hitungan yang belum dicatat. */
export function CalculatorButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <View>
      <RoundButton name="calculator-outline" label={count ? `Kalkulator kembalian, ${count} belum dicatat` : 'Kalkulator kembalian'} onPress={onPress} />
      {count ? (
        <View style={styles.badge} pointerEvents="none">
          <Text style={font(800, 11.5)}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
});
