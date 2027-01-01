import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { formatNumber } from '../lib/format';
import { KIND_LABEL, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';
import { Divider } from './Card';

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
 * diketuk → daftar dompet terbuka TEPAT di bawahnya (bukan Modal kedua, bukan deretan pil
 * yang turun baris bila namanya panjang). Pilih → tertutup lagi.
 */
export function WalletSelect({ label, wallets, value, onChange, placeholder = 'Pilih dompet', compact, short }: Props) {
  const [open, setOpen] = useState(false);
  const sel = wallets.find((w) => w.id === value);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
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
        <Ionicons name={open ? 'chevron-up' : 'chevron-expand'} size={20} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={styles.list} accessibilityRole="radiogroup">
          {wallets.map((w, i) => {
            const on = w.id === value;
            return (
              <View key={w.id}>
                {i ? <Divider /> : null}
                <Pressable
                  onPress={() => {
                    onChange(w.id);
                    setOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                >
                  <View style={styles.flex}>
                    <Text style={font(on ? 700 : 500, 15)} numberOfLines={1}>{w.name}</Text>
                    <Text style={font(500, 12, colors.muted)}>{KIND_LABEL[w.kind]}</Text>
                  </View>
                  <Text style={font(700, 14.5)}>{formatNumber(w.balance)}</Text>
                  <View style={styles.check}>
                    {on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 64, paddingVertical: 10 },
  compact: { minHeight: 50, paddingVertical: 5 },
  value: { flex: 1, alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.pressed },
  list: { backgroundColor: colors.field, marginHorizontal: 12, marginBottom: 12, borderRadius: 20, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 56 },
  flex: { flex: 1 },
  check: { width: 20, alignItems: 'center' },
});
