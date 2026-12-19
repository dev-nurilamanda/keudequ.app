import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { formatNumber } from '../lib/format';
import { InfoLabel } from './InfoTip';
import { colors, font } from '../theme';

/** Baris isian di dalam kartu: label kiri (+ ⓘ bila perlu penjelasan), kontrol kanan. */
export function FormRow({ label, info, sub, children }: { label: string; info?: string; sub?: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <InfoLabel label={label} info={info} />
        {/* sub = data singkat (mis. "Stok 12"), bukan kalimat penjelas — penjelasan masuk ⓘ */}
        {sub ? <Text style={font(500, 12, colors.muted)}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Kotak uang "Rp ____" rata kanan, angka besar. Nilai = teks angka mentah. */
export function MoneyInput({ value, onChangeText, ...rest }: { value: string; onChangeText: (t: string) => void } & Omit<TextInputProps, 'value' | 'onChangeText'>) {
  const shown = value ? formatNumber(Number(value)) : '';
  return (
    // Melebar mengikuti panjang angka supaya 100.000.000 tidak terpotong.
    <View style={[styles.money, { width: Math.min(220, Math.max(132, 58 + shown.length * 11.5)) }]}>
      <Text style={font(600, 13, colors.muted)}>Rp</Text>
      <TextInput
        value={shown}
        onChangeText={(t) => onChangeText(t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10))}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        selectTextOnFocus
        style={[font(700, 18), styles.moneyInput]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1, gap: 2 },
  money: {
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 14,
    gap: 4,
  },
  moneyInput: { flex: 1, textAlign: 'right', paddingVertical: 0 },
});
