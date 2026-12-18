import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { TextField } from '../components/TextField';
import { cartCount, cartProfit, cartTotal, changeDue, quickCash, type Cart } from '../lib/cart';
import { formatNumber, formatRupiah } from '../lib/format';
import { validatePayment, type Payment, type PaymentAccount } from '../lib/ledger';
import { colors, font } from '../theme';

type Props = {
  cart: Cart;
  accounts: PaymentAccount[];
  onEditLine: (productId: string) => void;
  onSave: (p: { payment: Payment; paid: number; note: string }) => void;
  onClose: () => void;
};

/** Pembayaran: ringkasan keranjang, cara bayar (Tunai / akun / Utang), catatan, untung. */
export function CheckoutPanel({ cart, accounts, onEditLine, onSave, onClose }: Props) {
  const [method, setMethod] = useState<string>('cash');
  const [paid, setPaid] = useState('');
  const [debtor, setDebtor] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  const total = cartTotal(cart);
  const profit = cartProfit(cart);
  const paidNum = Number(paid || 0);
  const change = paidNum ? changeDue(total, paidNum) : null;

  const account = accounts.find((a) => `acc:${a.id}` === method);
  const payment: Payment | null =
    method === 'cash'
      ? { kind: 'cash' }
      : method === 'debt'
        ? { kind: 'debt', debtor }
        : account
          ? { kind: 'account', account }
          : null;

  const err =
    validatePayment(payment) ??
    (method === 'cash' && paidNum > 0 && paidNum < total ? 'Uang diterima kurang dari total.' : null);

  const save = () => {
    setTried(true);
    if (err || !payment) return;
    onSave({ payment, paid: method === 'cash' ? paidNum : 0, note });
  };

  return (
    <SheetPanel
      title="Pembayaran"
      subtitle={`${cartCount(cart)} barang`}
      onClose={onClose}
      footer={
        <>
          {tried && err ? <Text style={[font(600, 13, colors.loss), styles.center]}>{err}</Text> : null}
          <PillButton title={`Simpan ${formatRupiah(total)}`} onPress={save} />
        </>
      }
    >
      <Card>
        {cart.map((l, i) => (
          <View key={l.productId}>
            {i ? <Divider /> : null}
            <Pressable
              onPress={() => onEditLine(l.productId)}
              accessibilityRole="button"
              accessibilityHint="Ubah jumlah atau harga"
              style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.field }]}
            >
              <View style={styles.flex}>
                <Text style={font(600, 14)} numberOfLines={1}>
                  {l.name}
                  {l.qty > 1 ? ` ×${l.qty}` : ''}
                </Text>
                <Text style={font(500, 12, colors.muted)}>
                  modal {formatNumber(l.cost)} · jual {formatNumber(l.price)} · ketuk untuk ubah
                </Text>
              </View>
              <Text style={font(700, 14)}>{formatNumber(l.price * l.qty)}</Text>
            </Pressable>
          </View>
        ))}
      </Card>

      <SegmentedControl<string>
        options={[
          { value: 'cash', label: 'Tunai' },
          ...accounts.map((a) => ({ value: `acc:${a.id}`, label: a.name })),
          { value: 'debt', label: 'Utang' },
        ]}
        value={method}
        onChange={setMethod}
      />
      {accounts.length === 0 ? (
        <Text style={[font(500, 12, colors.muted), styles.hint]}>
          Terima lewat bank atau e-wallet? Tambahkan dompetnya di tab Dompet, lalu nyalakan "Bisa untuk bayar pelanggan".
        </Text>
      ) : null}

      {method === 'cash' ? (
        <Card>
          <FormRow label="Uang diterima" hint="Boleh kosong">
            <MoneyInput value={paid} onChangeText={setPaid} accessibilityLabel="Uang diterima" />
          </FormRow>
          <View style={styles.quick}>
            {quickCash(total).map((v) => (
              <Chip key={v} label={v === total ? 'Uang pas' : formatNumber(v)} selected={paidNum === v} onCard onPress={() => setPaid(String(v))} />
            ))}
          </View>
          {paidNum ? (
            <>
              <Divider />
              <View style={styles.result}>
                <Text style={font(600, 14)}>{change === null ? 'Uang kurang' : 'Kembalian'}</Text>
                <Text style={font(800, 18, change === null ? colors.loss : colors.ink)}>
                  {formatRupiah(change === null ? total - paidNum : change)}
                </Text>
              </View>
            </>
          ) : null}
        </Card>
      ) : null}

      {method === 'debt' ? (
        <TextField
          label="Nama yang berutang"
          placeholder="mis. Bang Din"
          value={debtor}
          onChangeText={setDebtor}
          maxLength={60}
          autoCapitalize="words"
        />
      ) : null}

      <TextField label="Catatan" placeholder="Boleh kosong" value={note} onChangeText={setNote} maxLength={200} />

      <Card style={styles.result}>
        <Text style={font(700, 15)}>{profit < 0 ? 'Rugi' : 'Untung'}</Text>
        <Text style={font(800, 20, profit < 0 ? colors.loss : colors.profit)}>{formatRupiah(Math.abs(profit))}</Text>
      </Card>
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  center: { textAlign: 'center' },
  hint: { marginHorizontal: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16 },
});
