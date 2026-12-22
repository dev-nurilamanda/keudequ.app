import { useState, type Dispatch, type SetStateAction } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Select } from '../components/Select';
import { SegmentedControl } from '../components/SegmentedControl';
import { TextField } from '../components/TextField';
import { cartCount, cartProfit, cartTotal, changeDue, quickCash, type Cart } from '../lib/cart';
import { discountOf, discountOptions, fromKey } from '../lib/discount';
import { formatNumber, formatRupiah } from '../lib/format';
import { validatePayment, type Payment, type PaymentAccount } from '../lib/ledger';
import { colors, font } from '../theme';

export type CheckoutDraft = { method: Method; accountId?: string; paid: string; debtor: string; note: string; discKey: string };
export const EMPTY_CHECKOUT: CheckoutDraft = { method: 'cash', paid: '', debtor: '', note: '', discKey: 'none' };

type Props = {
  cart: Cart;
  /** Isian disimpan di layar induk: mengubah barang dari sini tidak menghapus nama pengutang, catatan, dan diskon. */
  draft: CheckoutDraft;
  onDraft: Dispatch<SetStateAction<CheckoutDraft>>;
  accounts: PaymentAccount[];
  /** Saldo akun (bila akun = dompet), untuk keterangan di dropdown. */
  balanceOf?: (id: string) => number | undefined;
  /** Daftar diskon siap pakai dari Pengaturan; kosong = baris Diskon disembunyikan. */
  discounts: number[];
  onEditLine: (productId: string) => void;
  onSave: (p: { payment: Payment; paid: number; note: string; discount: number }) => void;
  onClose: () => void;
};

type Method = 'cash' | 'account' | 'debt';
const METHODS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Tunai' },
  { value: 'account', label: 'Non-tunai' },
  { value: 'debt', label: 'Utang' },
];

/**
 * Pembayaran (desain Nuril 20 Des): Tunai | Non-tunai | Utang; Non-tunai → dropdown "Masuk ke"
 * (nama akun selalu utuh, tidak terpotong). Lalu catatan, diskon, dan untung yang tidak dominan.
 */
export function CheckoutPanel({ cart, draft, onDraft, accounts, balanceOf, discounts, onEditLine, onSave, onClose }: Props) {
  const { method, paid, debtor, note, discKey } = draft;
  const accountId = draft.accountId ?? (accounts.length === 1 ? accounts[0].id : undefined);
  const set = <K extends keyof CheckoutDraft>(k: K) => (v: CheckoutDraft[K]) => onDraft((d) => ({ ...d, [k]: v }));
  const [tried, setTried] = useState(false);

  const gross = cartTotal(cart);
  const discount = discountOf(fromKey(discKey), gross);
  const total = gross - discount;
  const profit = cartProfit(cart) - discount;
  const paidNum = Number(paid || 0);
  const change = paidNum ? changeDue(total, paidNum) : null;

  const account = accounts.find((a) => a.id === accountId);
  const payment: Payment | null =
    method === 'cash'
      ? { kind: 'cash' }
      : method === 'debt'
        ? { kind: 'debt', debtor }
        : account
          ? { kind: 'account', account }
          : null;

  const err =
    (method === 'account' && !account ? (accounts.length ? 'Pilih akun tempat uang masuk.' : 'Belum ada akun non-tunai. Tambahkan di tab Dompet.') : null) ??
    validatePayment(payment) ??
    (method === 'cash' && paidNum > 0 && paidNum < total ? 'Uang diterima kurang dari total.' : null);

  const save = () => {
    setTried(true);
    if (err || !payment) return;
    onSave({ payment, paid: method === 'cash' ? paidNum : 0, note, discount });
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
              style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.pressed }]}
            >
              <View style={styles.flex}>
                <Text style={font(600, 14)} numberOfLines={1}>
                  {l.name}
                  {l.qty > 1 ? ` ×${l.qty}` : ''}
                </Text>
                <Text style={font(500, 12, colors.muted)}>
                  modal {formatNumber(l.cost)} · jual {formatNumber(l.price)}
                </Text>
              </View>
              <Text style={font(700, 14)}>{formatNumber(l.price * l.qty)}</Text>
            </Pressable>
          </View>
        ))}
      </Card>

      <SegmentedControl<Method> options={METHODS} value={method} onChange={set('method')} />

      {method === 'account' ? (
        <Card>
          <Select
            label="Masuk ke"
            placeholder="Pilih akun"
            options={accounts.map((a) => {
              const b = balanceOf?.(a.id);
              return { value: a.id, title: a.name, sub: b === undefined ? undefined : `saldo ${formatNumber(b)}` };
            })}
            value={accountId}
            onChange={set('accountId')}
          />
        </Card>
      ) : null}

      {method === 'cash' ? (
        <Card>
          <FormRow label="Uang diterima">
            <MoneyInput value={paid} onChangeText={set('paid')} accessibilityLabel="Uang diterima" />
          </FormRow>
          <View style={styles.quick}>
            {quickCash(total).map((v) => (
              <Chip key={v} label={v === total ? 'Uang pas' : formatNumber(v)} selected={paidNum === v} onCard onPress={() => set('paid')(String(v))} />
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
          onChangeText={set('debtor')}
          maxLength={60}
          autoCapitalize="words"
        />
      ) : null}

      <TextField label="Catatan" placeholder="Opsional" value={note} onChangeText={set('note')} maxLength={200} />

      {discounts.length ? (
        <Card>
          <Select label="Diskon" options={discountOptions(discounts, false)} value={discKey} onChange={set('discKey')} />
          {discount ? (
            <Text style={[font(500, 12.5, colors.muted), styles.discNote]}>
              Harga {formatNumber(gross)} − diskon {formatNumber(discount)} = bayar {formatNumber(total)}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <View style={styles.profit}>
        <Text style={font(500, 13.5, colors.muted)}>{profit < 0 ? 'Rugi' : 'Untung'}</Text>
        <Text style={font(700, 15, profit < 0 ? colors.loss : colors.profit)}>{formatRupiah(Math.abs(profit))}</Text>
      </View>
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  center: { textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  discNote: { paddingHorizontal: 16, paddingBottom: 14, textAlign: 'right' },
  profit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 4 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16 },
});
