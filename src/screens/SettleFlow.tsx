import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Select } from '../components/Select';
import { groupDebtors, openBons, splitPayment, validateSettle, type Debtor } from '../lib/bon';
import { dayKey } from '../lib/day';
import { dueText, firstDue } from '../lib/due';
import { formatNumber, formatRupiah } from '../lib/format';
import { saleTitle, type Sale } from '../lib/ledger';
import { formatDay, formatWhen } from '../lib/reports';
import { settleBons } from '../lib/walletStore';
import { CASH_WALLET, type Journal, type Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';
import { SaleDetailPanel, type Replace } from './SaleDetailSheet';

type Props = {
  visible: boolean;
  bizId: string;
  uid: string;
  wallets: Wallet[];
  /** Semua bon & pelunasannya (dipegang MainTabs, dipakai juga daftar Penjualan). */
  debts: { sales: Sale[] | null; error: string | null };
  settlements: { journals: Journal[] | null; error: string | null };
  productExists: (id: string) => boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  onReplace: (r: Replace) => void;
};

/**
 * Pelunasan dari tab Penjualan (usulan Nuril 23 Des, docs/design/piutang/draf.png):
 * daftar orang → bonnya → bayar (boleh mencicil). Satu Modal berganti isi; kembali HP = mundur satu langkah.
 */
export function SettleFlow({ visible, bizId, uid, wallets, debts, settlements, productExists, onClose, onDone, onReplace }: Props) {
  const error = debts.error ?? settlements.error;
  const people = debts.sales && settlements.journals ? groupDebtors(openBons(debts.sales, settlements.journals)) : null;

  const [who, setWho] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [saleId, setSaleId] = useState<string | null>(null);
  // Orangnya bisa hilang dari daftar (bonnya dibatalkan, atau lunas dari HP lain) → kembali ke daftar.
  const person = people?.find((p) => p.key === who) ?? null;
  const sale = person ? (debts.sales?.find((s) => s.id === saleId) ?? null) : null;

  const reset = () => {
    setWho(null);
    setPaying(false);
    setSaleId(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const back = sale ? () => setSaleId(null) : person && paying ? () => setPaying(false) : person ? () => setWho(null) : undefined;

  return (
    <SheetModal visible={visible} onClose={close} onBack={back}>
      {!visible ? null : sale ? (
        <SaleDetailPanel
          bizId={bizId}
          uid={uid}
          sale={sale}
          productExists={productExists}
          onClose={() => setSaleId(null)}
          onReplace={onReplace}
          onDone={(msg) => {
            reset();
            onDone(msg);
          }}
        />
      ) : person && paying ? (
        <PayPanel
          person={person}
          bizId={bizId}
          uid={uid}
          wallets={wallets}
          onBack={() => setPaying(false)}
          onClose={close}
          onDone={(msg) => {
            reset();
            onDone(msg);
          }}
        />
      ) : person ? (
        <SheetPanel
          title={person.name}
          subtitle={`${person.bons.length} bon belum lunas`}
          onBack={() => setWho(null)}
          onClose={close}
          footer={<PillButton title="Bayar" onPress={() => setPaying(true)} />}
        >
          <Card>
            {person.bons.map((b) => (
              <View key={b.sale.id}>
                <Row
                  title={saleTitle(b.sale.items)}
                  sub={`${formatWhen(b.sale.clientCreatedAt)}${b.settled ? ` · sudah dibayar ${formatNumber(b.settled)}` : ''}`}
                  due={b.sale.due}
                  note={b.sale.note}
                  value={b.remaining}
                  hint="Lihat detail transaksi"
                  onPress={() => setSaleId(b.sale.id)}
                />
                <Divider />
              </View>
            ))}
            <Total label="Total utang" value={person.total} />
          </Card>
        </SheetPanel>
      ) : (
        <SheetPanel
          title="Pelunasan"
          subtitle={people?.length ? `${people.length} orang belum bayar · total ${formatNumber(people.reduce((a, p) => a + p.total, 0))}` : undefined}
          onClose={close}
        >
          {error ? (
            <Text style={[font(600, 14, colors.loss), styles.empty]}>Bon gagal dimuat: {error}</Text>
          ) : !people ? (
            <ActivityIndicator style={styles.empty} color={colors.ink} />
          ) : !people.length ? (
            <Text style={[type.caption, styles.empty]}>Tidak ada yang berutang.</Text>
          ) : (
            <Card>
              {people.map((p, i) => (
                <View key={p.key}>
                  {i ? <Divider /> : null}
                  <Row
                    title={p.name}
                    sub={`Sejak ${formatWhen(p.bons[0].sale.clientCreatedAt)} · ${p.bons.length} bon`}
                    due={firstDue(p.bons.map((b) => b.sale.due))}
                    value={p.total}
                    hint="Lihat bon dan bayar"
                    onPress={() => setWho(p.key)}
                  />
                </View>
              ))}
            </Card>
          )}
        </SheetPanel>
      )}
    </SheetModal>
  );
}

type Method = 'cash' | 'account';
const METHODS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Tunai' },
  { value: 'account', label: 'Non-tunai' },
];

/** Seperti halaman Pembayaran, tanpa Utang dan Diskon. Sisa tiap bon kelihatan sebelum disimpan. */
function PayPanel({
  person,
  bizId,
  uid,
  wallets,
  onBack,
  onClose,
  onDone,
}: {
  person: Debtor;
  bizId: string;
  uid: string;
  wallets: Wallet[];
  onBack: () => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const accounts = wallets.filter((w) => w.active && w.payable && w.kind !== 'cash');
  const [method, setMethod] = useState<Method>('cash');
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const accountId = picked ?? (accounts.length === 1 ? accounts[0].id : undefined);
  const [amt, setAmt] = useState(String(person.total));
  const [tried, setTried] = useState(false);
  const saved = useRef(false); // ketukan ganda tidak mencatat dua kali

  const amount = Number(amt || 0);
  const wallet = method === 'cash' ? wallets.find((w) => w.id === CASH_WALLET) : accounts.find((w) => w.id === accountId);
  const err =
    method === 'account' && !accounts.length
      ? 'Belum ada akun non-tunai. Tambahkan di tab Dompet.'
      : validateSettle(person.total, amount, wallet?.id);
  const over = amount > person.total;
  const parts = splitPayment(person.bons, over ? 0 : amount);
  const left = person.total - (over ? 0 : amount);

  const save = () => {
    setTried(true);
    if (err || !wallet || saved.current) return;
    saved.current = true;
    settleBons(
      bizId,
      uid,
      wallet,
      parts.filter((p) => p.pay > 0).map((p) => ({ saleId: p.bon.sale.id, amount: p.pay, note: `${person.name} · ${saleTitle(p.bon.sale.items)}` })),
    ).catch((e: Error) => Alert.alert('Gagal mencatat pelunasan', e.message));
    onDone(`${person.name} bayar ${formatNumber(amount)}, ${left ? `sisa ${formatNumber(left)}` : 'lunas'}`);
  };

  return (
    <SheetPanel
      title={`Pelunasan ${person.name}`}
      subtitle={`${person.bons.length} bon · utang ${formatNumber(person.total)}`}
      onBack={onBack}
      onClose={onClose}
      footer={
        <>
          {err && (tried || over) ? <Text style={[font(600, 13, colors.loss), styles.center]}>{err}</Text> : null}
          <PillButton title={`Simpan ${formatRupiah(amount)}`} onPress={save} />
        </>
      }
    >
      <SegmentedControl<Method> options={METHODS} value={method} onChange={setMethod} />
      {method === 'account' ? (
        <Card>
          <Select
            label="Masuk ke"
            placeholder="Pilih akun"
            options={accounts.map((w) => ({ value: w.id, title: w.name, sub: `saldo ${formatNumber(w.balance)}` }))}
            value={accountId}
            onChange={setPicked}
          />
        </Card>
      ) : null}
      <Card>
        <FormRow label="Dibayar" info="Boleh sebagian, sisanya tetap tercatat. Untung tidak bertambah: sudah dihitung saat bonnya dibuat.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah dibayar" />
        </FormRow>
        <View style={styles.quick}>
          <Chip label={`Lunas ${formatNumber(person.total)}`} selected={amount === person.total} onCard onPress={() => setAmt(String(person.total))} />
        </View>
      </Card>
      {person.bons.length > 1 ? <Text style={[type.section, styles.section]}>Dipotong dari bon paling lama</Text> : null}
      <Card>
        {parts.map((p) => (
          <View key={p.bon.sale.id}>
            <View style={styles.part}>
              <Text style={[font(500, 14, colors.muted), styles.flex]} numberOfLines={1}>{saleTitle(p.bon.sale.items)}</Text>
              <Text style={font(700, 14, p.left ? colors.ink : colors.profit)}>
                {!p.left ? `${formatNumber(p.pay)} · lunas` : p.pay ? `${formatNumber(p.pay)} · sisa ${formatNumber(p.left)}` : `sisa ${formatNumber(p.left)}`}
              </Text>
            </View>
            <Divider />
          </View>
        ))}
        <Total label={`Sisa utang ${person.name}`} value={left} />
      </Card>
    </SheetPanel>
  );
}

function Row({ title, sub, due, note, value, hint, onPress }: { title: string; sub: string; /** Jatuh tempo; lewat = merah. */ due?: string; /** Catatan bon, mis. janji bayar: dibutuhkan saat menagih. */ note?: string; value: number; hint: string; onPress: () => void }) {
  const today = dayKey();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
    >
      <View style={styles.flex}>
        <Text style={font(600, 14.5)} numberOfLines={1}>{title}</Text>
        <Text style={type.tiny} numberOfLines={2}>{sub}</Text>
        {due ? <Text style={font(600, 12.5, due < today ? colors.loss : colors.debt)}>Jatuh tempo {formatDay(due)} · {dueText(today, due)}</Text> : null}
        {note ? <Text style={font(600, 12.5, colors.debt)} numberOfLines={2}>{note}</Text> : null}
      </View>
      <Text style={font(700, 14.5)}>{formatNumber(value)}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.part}>
      <Text style={[font(700, 14), styles.flex]} numberOfLines={1}>{label}</Text>
      <Text style={font(700, 14.5, value ? colors.debt : colors.profit)}>{value ? formatNumber(value) : 'Lunas'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  empty: { textAlign: 'center', paddingHorizontal: 16, paddingVertical: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  part: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  quick: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 14 },
  section: { paddingHorizontal: 16 },
});
