import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font, pressedBg, pressedScale } from '../theme';

/** − jumlah + (tombol bulat 44). */
export function Stepper({ value, onChange, min = 1, max = 999, step = 1, unit = '', name = 'jumlah' }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; name?: string }) {
  return (
    <View style={styles.row}>
      <Btn label="−" a11y={`Kurangi ${name}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <Text style={[font(800, 18), styles.value]} accessibilityLabel={`${name === 'jumlah' ? 'Jumlah' : name} ${value}${unit}`}>{value}{unit}</Text>
      <Btn label="+" a11y={`Tambah ${name}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}

function Btn({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [styles.btn, pressed && !disabled && { backgroundColor: pressedBg(colors.field), ...pressedScale }, disabled && { opacity: 0.4 }]}
    >
      <Text style={font(700, 22)}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 36, textAlign: 'center' },
});
