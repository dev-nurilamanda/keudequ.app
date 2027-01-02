import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Animated, BackHandler, Easing, Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { DueRow, DueSheet } from '../components/DueDate';
import { DownPayment } from '../components/DownPayment';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Select } from '../components/Select';
import { SegmentedControl } from '../components/SegmentedControl';
import { PageBody } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { downError } from '../lib/bon';
import { cartProfit, cartTotal, changeDue, quickCash, type Cart } from '../lib/cart';
import { dayKey } from '../lib/day';
import { discountOf, discountOptions, fromKey } from '../lib/discount';
import { formatNumber, formatRupiah } from '../lib/format';
import { validatePayment, type Payment, type PaymentAccount } from '../lib/ledger';
import type { Down } from '../lib/sales';
import { CASH_WALLET, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';

export type CheckoutDraft = { method: Method; accountId?: string; paid: string; restTo?: string; debtor: string; /** Jatuh tempo, '' = tidak ditentukan. */ due: string; down: string; downTo: string; note: string; discKey: string };
export const EMPTY_CHECKOUT: CheckoutDraft = { method: 'cash', paid: '', debtor: '', due: '', down: '', downTo: CASH_WALLET, note: '', discKey: 'none' };

type Props = {
  cart: Cart;
  /** Isian disimpan di layar induk: mengubah barang dari sini tidak menghapus nama pengutang, catatan, dan diskon. */
  draft: CheckoutDraft;
  onDraft: Dispatch<SetStateAction<CheckoutDraft>>;
  accounts: PaymentAccount[];
  /** Untuk saldo di dropdown dan "Dibayar sekarang"; null = belum dimuat. */
  wallets: Wallet[] | null;
  /** Daftar diskon siap pakai dari Pengaturan; kosong = baris Diskon disembunyikan. */
  discounts: number[];
  /** Pilihan hari untuk catatan pengganti. */
  dayChoice?: ReactNode;
  onEditLine: (productId: string) => void;
  onSave: (p: { payment: Payment; paid: number; note: string; discount: number; down?: Down }) => void;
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
 * Satu layar penuh (Nuril 25 Des), langsung di layar, bukan Modal: dua Modal berurutan sering gagal muncul di Android.
 */
export function CheckoutPanel({ cart, draft, onDraft, accounts, wallets, discounts, dayChoice, onEditLine, onSave, onClose }: Props) {
  const { method, paid, restTo, debtor, due, down, downTo, note, discKey } = draft;
  const accountId = draft.accountId ?? (accounts.length === 1 ? accounts[0].id : undefined);
  const set = <K extends keyof CheckoutDraft>(k: K) => (v: CheckoutDraft[K]) => onDraft((d) => ({ ...d, [k]: v }));
  const [dating, setDating] = useState(false);
  const today = dayKey();
  const [tried, setTried] = useState(false);

  // Naik dari bawah, seperti halaman Transfer.
  const { height } = useWindowDimensions();
  const y = useRef(new Animated.Value(height)).current;
  useEffect(() => {
    Animated.timing(y, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [y]);

  // Tombol kembali HP: ke daftar produk, isian tetap tersimpan.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dating) setDating(false);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, dating]);

  const gross = cartTotal(cart);
  const discount = discountOf(fromKey(discKey), gross);
  const total = gross - discount;
  const profit = cartProfit(cart) - discount;
  const paidNum = Number(paid || 0);
  const change = paidNum ? changeDue(total, paidNum) : null;

  const downNum = wallets ? Number(down || 0) : 0;
  const downWallet = wallets?.find((w) => w.id === downTo);

  const account = accounts.find((a) => a.id === accountId);
  const accountOptions = accounts.map((a) => {
    const b = wallets?.find((w) => w.id === a.id)?.balance;
    return { value: a.id, title: a.name, sub: b === undefined ? undefined : `saldo ${formatNumber(b)}` };
  });

  // Bayar campur (Nuril 25 Des): tunai kurang → sisanya lewat satu dompet, jumlahnya dihitung sendiri.
  // Dompetnya harus dipilih sadar, tidak pernah otomatis: salah ketik uang tunai tidak boleh jadi bayar campur.
  const short = paidNum > 0 && change === null ? total - paidNum : 0;
  const restAccount = short ? accounts.find((a) => a.id === restTo) : undefined;
  const payment: Payment | null =
    method === 'cash'
      ? { kind: 'cash', ...(restAccount ? { rest: { account: restAccount, amount: short } } : {}) }
      : method === 'debt'
        ? { kind: 'debt', debtor, ...(due ? { due } : {}) }
        : account
          ? { kind: 'account', account }
          : null;

  // Pesannya sudah tampil di kartu "Dibayar sekarang", jadi tidak diulang di atas tombol.
  const downErr = method === 'debt' ? downError(total, downNum, downWallet?.id) : null;
  const err =
    (method === 'account' && !account ? (accounts.length ? 'Pilih akun tempat uang masuk.' : 'Belum ada akun non-tunai. Tambahkan di tab Dompet.') : null) ??
    validatePayment(payment) ??
    downErr ??
    (method === 'cash' && short && !restAccount
      ? accounts.length ? `Kurang ${formatNumber(short)}. Pilih dompet untuk sisanya.` : 'Uang diterima kurang dari total.'
      : null);

  const save = () => {
    setTried(true);
    if (err || !payment) return;
    onSave({
      payment,
      paid: method === 'cash' ? paidNum : 0,
      note,
      discount,
      ...(method === 'debt' && downNum && downWallet ? { down: { amount: downNum, wallet: downWallet } } : {}),
    });
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: y }] }]}>
    <PageBody
      title="Pembayaran"
      onClose={onClose}
      footer={
        <>
          {tried && err && err !== downErr ? <Text style={[font(600, 13, colors.loss), styles.center]}>{err}</Text> : null}
          <PillButton title={`Simpan ${formatRupiah(total)}`} onPress={save} />
        </>
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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

      {dayChoice}

      <SegmentedControl<Method> options={METHODS} value={method} onChange={set('method')} />

      {method === 'account' ? (
        <Card>
          <Select
            label="Masuk ke"
            placeholder="Pilih akun"
            options={accountOptions}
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
          {short && accounts.length ? (
            <>
              <Divider />
              <Select label={`Sisa ${formatNumber(short)} lewat`} placeholder="Pilih dompet" options={accountOptions} value={restAccount?.id} onChange={set('restTo')} />
              {restAccount ? (
                <>
                  <Divider />
                  <View style={styles.parts}>
                    <Part name="Laci tunai" amount={paidNum} />
                    <Part name={restAccount.name} amount={short} />
                  </View>
                </>
              ) : null}
            </>
          ) : paidNum ? (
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
      {method === 'debt' ? (
        <Card>
          <DueRow
            today={today}
            value={due}
            onPress={() => {
              Keyboard.dismiss();
              setDating(true);
            }}
          />
        </Card>
      ) : null}
      {method === 'debt' && wallets ? (
        <DownPayment owed={total} value={down} onChange={set('down')} walletId={downTo} onWallet={set('downTo')} wallets={wallets} />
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
      </ScrollView>
    </PageBody>
    {dating ? (
      <DueSheet
        today={today}
        value={due}
        onClose={() => setDating(false)}
        onPick={(d) => {
          set('due')(d);
          setDating(false);
        }}
      />
    ) : null}
    </Animated.View>
  );
}

function Part({ name, amount }: { name: string; amount: number }) {
  return (
    <View style={styles.part}>
      <Text style={[font(500, 14, colors.muted), styles.flex]} numberOfLines={1}>{name}</Text>
      <Text style={font(700, 15, colors.profit)}>+{formatNumber(amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  part: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  flex: { flex: 1, gap: 2 },
  center: { textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  discNote: { paddingHorizontal: 16, paddingBottom: 14, textAlign: 'right' },
  profit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 4 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16 },
});
