import { StyleSheet, Text, View } from 'react-native';
import { downError } from '../lib/bon';
import { formatNumber, formatRupiah } from '../lib/format';
import { CASH_WALLET, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';
import { Card, Divider } from './Card';
import { FormRow, MoneyInput } from './FormRow';
import { Expand } from './Expand';
import { Select } from './Select';

type Props = {
  /** Nilai bon sebelum dibayar sebagian. */
  owed: number;
  value: string;
  onChange: (v: string) => void;
  walletId: string;
  onWallet: (id: string) => void;
  wallets: Wallet[];
  /** Di dalam lembar: pilihan dompetnya melebar di tempat, tanpa pop-up kedua. */
  inline?: boolean;
};

/** "Dibayar sekarang" pada utang (Nuril 25 Des): bayar sebagian langsung dicatat, tanpa membuka Pelunasan lagi. */
export function DownPayment({ owed, value, onChange, walletId, onWallet, wallets, inline }: Props) {
  const amount = Number(value || 0);
  const err = owed > 0 ? downError(owed, amount, walletId) : null;
  // Saldo laci tidak ditampilkan: hitungan fisiknya harus buta (sama seperti Pelunasan).
  const options = wallets
    .filter((w) => w.id === CASH_WALLET || (w.active && w.payable && w.kind !== 'cash'))
    .map((w) => ({ value: w.id, title: w.name, sub: w.id === CASH_WALLET ? undefined : `saldo ${formatNumber(w.balance)}` }));
  return (
    <Card>
      <FormRow label="Dibayar sekarang">
        <MoneyInput value={value} onChangeText={onChange} accessibilityLabel="Dibayar sekarang" />
      </FormRow>
      {amount > 0 ? (
        <>
          <Divider />
          {inline ? <Expand bare label="Masuk ke" options={options} value={walletId} onChange={onWallet} /> : <Select label="Masuk ke" options={options} value={walletId} onChange={onWallet} />}
          <Divider />
          {err ? (
            <Text style={[font(600, 13, colors.loss), styles.err]}>{err}</Text>
          ) : (
            <View style={styles.left}>
              <Text style={font(600, 15)}>Sisa bon</Text>
              <Text style={font(800, 18, colors.debt)}>{formatRupiah(Math.max(0, owed - amount))}</Text>
            </View>
          )}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  left: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 16 },
  err: { paddingHorizontal: 16, paddingVertical: 14 },
});
