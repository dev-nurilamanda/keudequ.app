import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useMenu } from './PopMenu';
import { Pressable } from './Pressable';
import { formatNumber } from '../lib/format';
import { KIND_LABEL, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';

type Props = {
  label: string;
  wallets: Wallet[];
  value?: string;
  onChange: (id: string) => void;
  /** Teks bila belum ada yang dipilih. */
  placeholder?: string;
  /** Baris lebih pendek (Transfer: keypad butuh tempat). */
  compact?: boolean;
  /** Saldo ditulis merah "tidak cukup". */
  short?: boolean;
};

/**
 * Dropdown dompet (keputusan Nuril 20 Des): satu baris rapi "Label · Nama, saldo ⇕";
 * diketuk → daftar dompet naik dari bawah, layarnya tidak bergeser (PopMenu, Nuril 2 Jan).
 */
export function WalletSelect({ label, wallets, value, onChange, placeholder = 'Pilih dompet', compact, short }: Props) {
  const menu = useMenu();
  const sel = wallets.find((w) => w.id === value);
  return (
    <Pressable
      onPress={() => menu({ title: label, items: wallets.map((w) => ({ value: w.id, title: w.name, sub: KIND_LABEL[w.kind], right: formatNumber(w.balance) })), value, onPick: onChange })}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${sel?.name ?? placeholder}`}
      style={({ pressed }) => [styles.row, compact && styles.compact, pressed && styles.pressed]}
    >
      <Text style={font(600, 15)}>{label}</Text>
      <View style={styles.value}>
        <Text style={font(sel ? 700 : 500, 15, sel ? colors.ink : colors.muted)} numberOfLines={1}>
          {sel?.name ?? placeholder}
        </Text>
        {sel ? <Text style={font(short ? 600 : 500, 12, short ? colors.loss : colors.muted)}>saldo {formatNumber(sel.balance)}{short ? ' tidak cukup' : ''}</Text> : null}
      </View>
      <Ionicons name="chevron-expand" size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 64, paddingVertical: 10 },
  compact: { minHeight: 50, paddingVertical: 5 },
  value: { flex: 1, alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.pressed },
});
