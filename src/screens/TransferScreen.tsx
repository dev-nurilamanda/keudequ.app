import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { DownPayment } from '../components/DownPayment';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Select } from '../components/Select';
import { Sheet } from '../components/Sheet';
import { WalletSelect } from '../components/WalletSelect';
import { downError } from '../lib/bon';
import { discountOf, discountOptions, fromKey } from '../lib/discount';
import { formatNumber, formatRupiah } from '../lib/format';
import { lastPairFee, recordTransfer } from '../lib/sales';
import {
  adminFor,
  defaultFee,
  isApart,
  isOwed,
  pairKey,
  samePlatform,
  shortage,
  trxMoney,
  validateTrx,
  type AdminTariff,
  type Platform,
  type TrxInput,
  type TrxKind,
} from '../lib/transfer';
import { CASH_WALLET, type Wallet } from '../lib/wallets';
import { colors, font, radius } from '../theme';
import { PlatformSheet } from './PlatformSheet';

type Props = {
  /** null = tertutup; selain itu jenis awal (tombol yang diketuk di Pilih produk). */
  kind: TrxKind | null;
  bizId: string;
  uid: string;
  wallets: Wallet[] | null;
  tariff: AdminTariff;
  /** Daftar diskon siap pakai (Pengaturan → Diskon). */
  discounts: number[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

/** Dompet terakhir per jenis, selama aplikasi terbuka (kasir biasanya memakai dompet yang sama). */
const lastWallet: Partial<Record<TrxKind, string>> = {};
const rememberWallet = (k: TrxKind, id: string) => {
  lastWallet[k] = id;
};

const KIND_OPTIONS: { value: TrxKind; label: string }[] = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'withdraw', label: 'Tarik tunai' },
];

/** Dari mana admin diambil. Terpisah = dibayar sendiri, tidak ikut nominal. */
type AdminMode = 'add' | 'cut' | 'apart';

type Pay = 'cash' | 'debt';
const PAY_OPTIONS: { value: Pay; label: string }[] = [
  { value: 'cash', label: 'Tunai' },
  { value: 'debt', label: 'Utang' },
];

const num = (s: string) => Number(s || 0);
const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : formatNumber(n));

/**
 * Transfer & Tarik tunai (halaman penuh, keputusan Nuril 20 Des).
 * Dicatat SESUDAH transaksi selesai. Admin & biaya bank terisi otomatis, tetap bisa diubah.
 */
export function TransferScreen({ kind: initialKind, bizId, uid, wallets, tariff, discounts, onClose, onSaved }: Props) {
  const visible = initialKind !== null;
  const [kind, setKind] = useState<TrxKind>('transfer');
  const [nominal, setNominal] = useState('');
  const [admin, setAdmin] = useState('');
  const [mode, setMode] = useState<AdminMode>('add');
  const [adminPick, setAdminPick] = useState(CASH_WALLET);
  const [walletId, setWalletId] = useState('');
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [fee, setFee] = useState('');
  const [note, setNote] = useState('');
  const [pay, setPay] = useState<Pay>('cash');
  const [debtor, setDebtor] = useState('');
  const [down, setDown] = useState('');
  const [downTo, setDownTo] = useState(CASH_WALLET);
  const [discKey, setDiscKey] = useState('none');
  const [picking, setPicking] = useState(false);
  // Diubah tangan = jangan ditimpa angka otomatis.
  const adminTouched = useRef(false);
  const feeTouched = useRef(false);

  const choices = useMemo(
    () => (wallets ?? []).filter((w) => w.active && (w.kind === 'bank' || w.kind === 'ewallet')),
    [wallets],
  );
  const wallet = choices.find((w) => w.id === walletId);
  const cash = (wallets ?? []).find((w) => w.id === CASH_WALLET);

  // Buka: mulai bersih, dompet terakhir untuk jenis ini.
  useEffect(() => {
    if (!initialKind) return;
    setKind(initialKind);
    setNominal('');
    setAdmin('');
    setMode('add');
    setAdminPick(CASH_WALLET);
    setPlatform(null);
    setFee('');
    setNote('');
    setPay('cash');
    setDebtor('');
    setDown('');
    setDownTo(CASH_WALLET);
    setDiscKey('none');
    setPicking(false);
    adminTouched.current = false;
    feeTouched.current = false;
  }, [initialKind]);

  // Dompet bawaan: yang terakhir dipakai untuk jenis ini, atau yang pertama.
  useEffect(() => {
    if (!visible) return;
    const last = lastWallet[kind];
    setWalletId((cur) => {
      if (cur && choices.some((w) => w.id === cur)) return cur;
      return choices.find((w) => w.id === last)?.id ?? choices[0]?.id ?? '';
    });
  }, [visible, kind, choices]);

  // Tarik tunai: admin terpisah ke dompet yang sama = Ditambah, jadi dompet itu tidak ditawarkan.
  // Transfer: boleh, adminnya dikirim ke dompet yang dipakai mentransfer.
  const adminWallets = [...(cash ? [cash] : []), ...choices.filter((w) => kind === 'transfer' || w.id !== wallet?.id)];
  const adminTo = adminWallets.some((w) => w.id === adminPick) ? adminPick : CASH_WALLET;

  // Admin otomatis dari tarif bertingkat.
  const n = num(nominal);
  useEffect(() => {
    if (adminTouched.current) return;
    const a = adminFor(n, platform?.kind, tariff);
    setAdmin(a ? String(a) : '');
  }, [n, platform?.kind, tariff.small, tariff.smallMax, tariff.mid, tariff.midMax, tariff.high]); // eslint-disable-line react-hooks/exhaustive-deps

  // Biaya bank otomatis tiap kali pasangan (jenis + dompet + platform) berubah.
  const pair = wallet && platform ? pairKey(kind, wallet.id, platform) : '';
  useEffect(() => {
    feeTouched.current = false;
    if (!wallet || !platform) return setFee('');
    const first = defaultFee(kind, wallet, platform);
    setFee(first ? String(first) : '');
    if (samePlatform(wallet, platform)) return;
    let alive = true;
    lastPairFee(bizId, pair)
      .then((remembered) => {
        if (!alive || feeTouched.current || remembered === undefined) return;
        setFee(remembered ? String(remembered) : '');
      })
      .catch(() => undefined); // tidak bisa membaca = tetap pakai angka bawaan
    return () => {
      alive = false;
    };
  }, [pair]); // eslint-disable-line react-hooks/exhaustive-deps

  const discount = discountOf(fromKey(discKey), num(admin));
  const input: TrxInput = { kind, nominal: n, admin: num(admin), cut: mode === 'cut', fee: num(fee), walletId: wallet?.id ?? '', discount, ...(kind === 'transfer' && pay === 'debt' ? { debtor } : {}), ...(mode === 'apart' ? { adminTo } : {}) };
  const owed = isOwed(input);
  const apart = isApart(input);
  const money = trxMoney(input);
  const short = shortage(input, wallet, cash);
  const transfer = kind === 'transfer';
  const adminName = adminWallets.find((w) => w.id === adminTo)?.name;
  const apartText = apart ? ` · admin ${formatNumber(money.charged)} terpisah` : '';
  const downNum = owed ? num(down) : 0;
  const downWallet = wallets?.find((w) => w.id === downTo);

  const save = () => {
    const err = validateTrx(input, platform) ?? downError(money.customerPays, downNum, downWallet?.id);
    if (err || !platform || !wallets) return Alert.alert('Periksa lagi', err ?? 'Dompet belum dimuat.');
    try {
      const res = recordTransfer({ ...input, businessId: bizId, cashierUid: uid, platform, pair, note, wallets, ...(downNum && downWallet ? { down: { amount: downNum, wallet: downWallet } } : {}) });
      res.synced.catch((e: Error) => Alert.alert('Server menolak transaksi', e.message));
      rememberWallet(kind, input.walletId);
      onSaved(`${res.title} tercatat · ${owed ? `bon ${debtor.trim()} ${downNum ? 'sisa ' : ''}${formatRupiah(money.customerPays - downNum)}` : `untung ${formatRupiah(money.profit)}`}`);
    } catch (e) {
      Alert.alert('Gagal mencatat', (e as Error).message);
    }
  };

  return (
    <Sheet
      visible={visible}
      title="Transfer & tarik tunai"
      onClose={picking ? () => setPicking(false) : onClose}
      footer={<PillButton title="Simpan" onPress={save} disabled={!choices.length} />}
      overlay={
        picking ? (
          <PlatformSheet
            title={transfer ? 'Pilih tujuan' : 'Pilih asal uang'}
            value={platform}
            onPick={(p) => {
              setPlatform(p);
              setPicking(false);
            }}
            onClose={() => setPicking(false)}
          />
        ) : null
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={setKind} />

        <Card>
          <FormRow label="Nominal">
            <MoneyInput value={nominal} onChangeText={setNominal} accessibilityLabel="Nominal" />
          </FormRow>
          <Divider />
          <View style={styles.block}>
            <FormRow
              label="Admin"
              info={`Tarif jasamu, terisi otomatis dari tarif di Pengaturan. Ditambah: pelanggan membayar nominal + admin. Dipotong: admin diambil dari nominal. Terpisah: ${transfer ? 'pelanggan membayar pas nominalnya, kamu mengirim pas' : 'yang dikirim dan diterima sama-sama pas'}, admin dibayar sendiri.`}
            >
              <MoneyInput
                value={admin}
                onChangeText={(t) => {
                  adminTouched.current = true;
                  setAdmin(t);
                }}
                accessibilityLabel="Admin"
              />
            </FormRow>
            <Mini value={mode} onChange={setMode} />
          </View>
          {apart ? (
            <>
              <Divider />
              <Select
                label="Admin masuk ke"
                options={adminWallets.map((w) => ({ value: w.id, title: w.name, sub: w.id === CASH_WALLET ? undefined : `saldo ${formatNumber(w.balance)}` }))}
                value={adminTo}
                onChange={setAdminPick}
              />
            </>
          ) : null}
          <Divider />
          {choices.length ? (
            <WalletSelect label={transfer ? 'Transfer dari' : 'Masuk ke'} wallets={choices} value={walletId} onChange={setWalletId} />
          ) : (
            <Text style={[font(500, 13.5, colors.loss), styles.warn]}>Belum ada dompet bank atau e-wallet. Tambahkan di tab Dompet.</Text>
          )}
          {short ? (
            <Text style={[font(600, 13, colors.loss), styles.warn]}>
              Saldo {short.name} tidak cukup · sisa {formatRupiah(short.balance)}
            </Text>
          ) : null}
          <Divider />
          <Pressable
            onPress={() => setPicking(true)}
            accessibilityRole="button"
            accessibilityLabel={transfer ? 'Pilih tujuan' : 'Pilih asal uang'}
            style={({ pressed }) => [styles.platformRow, pressed && { backgroundColor: colors.pressed }]}
          >
            <Text style={font(600, 15)}>{transfer ? 'Tujuan' : 'Dari'}</Text>
            <Text
              style={[font(platform ? 700 : 500, 15, platform ? colors.ink : colors.muted), styles.platformValue]}
              numberOfLines={1}
            >
              {platform?.name ?? 'Pilih'}
            </Text>
            <Ionicons name="chevron-expand" size={20} color={colors.muted} />
          </Pressable>
          <Divider />
          <FormRow
            label="Biaya bank"
            info="Biaya yang dipotong bank atau e-wallet dari dompetmu. Terisi otomatis: sesama platform 0, antarbank 2.500 (BI-FAST), selain itu biaya terakhir untuk pasangan yang sama. Mengurangi untung."
          >
            <MoneyInput
              value={fee}
              onChangeText={(t) => {
                feeTouched.current = true;
                setFee(t);
              }}
              accessibilityLabel="Biaya bank"
            />
          </FormRow>
        </Card>

        {transfer ? (
          <>
            <Text style={[font(600, 13.5, colors.muted), styles.payLabel]}>Pelanggan bayar</Text>
            <SegmentedControl options={PAY_OPTIONS} value={pay} onChange={setPay} />
            {owed ? (
              <TextInput
                value={debtor}
                onChangeText={setDebtor}
                placeholder="Nama yang berutang"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Nama yang berutang"
                maxLength={60}
                autoCapitalize="words"
                style={[font(500, 15), styles.note]}
              />
            ) : null}
            {owed && wallets ? (
              <DownPayment owed={money.customerPays} value={down} onChange={setDown} walletId={downTo} onWallet={setDownTo} wallets={wallets} />
            ) : null}
          </>
        ) : null}

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={owed ? 'Penerima, janji bayar (opsional)' : transfer ? 'Nama penerima (opsional)' : 'Catatan (opsional)'}
          placeholderTextColor={colors.muted}
          maxLength={200}
          style={[font(500, 15), styles.note]}
        />

        <Card>
          <Select label="Diskon" options={discountOptions(discounts, true)} value={discKey} onChange={setDiscKey} />
          {discount ? (
            <Text style={[font(500, 12.5, colors.muted), styles.discNote]}>
              Admin {formatNumber(num(admin))} − diskon {formatNumber(discount)} = {formatNumber(money.charged)}
            </Text>
          ) : null}
        </Card>

        {n > 0 && wallet && cash ? (
          <Card style={styles.summary}>
            <Text style={font(500, 12.5, colors.muted)}>
              {transfer
                ? `${owed ? 'Belum dibayar' : 'Bayar tunai'} ${formatNumber(money.customerPays - downNum)} · kamu kirim ${formatNumber(money.customerGets)}${apartText}`
                : `Pelanggan kirim ${formatNumber(money.customerPays)} · terima tunai ${formatNumber(money.customerGets)}${apartText}`}
            </Text>
            {(transfer
              ? [
                  [owed ? `Bon ${debtor.trim()}`.trim() : cash.name, money.cash - downNum],
                  ...(downNum && downWallet ? [[downWallet.name, downNum] as [string, number]] : []),
                  [wallet.name, money.wallet],
                  ...(apart ? [[`${adminName}, admin masuk`, money.charged] as [string, number]] : []),
                ]
              : [
                  [wallet.name, money.wallet],
                  ...(!apart
                    ? [[cash.name, money.cash]]
                    : adminTo === CASH_WALLET
                      ? [[`${cash.name}, diserahkan`, -money.customerGets], [`${cash.name}, admin masuk`, money.charged]]
                      : [[cash.name, money.cash], [`${adminName}, admin masuk`, money.charged]]),
                ]
            ).map(([name, v]) => (
              <View key={`${name}${v}`} style={styles.deltaRow}>
                <Text style={font(500, 14)}>{name}</Text>
                <Text style={font(700, 14, Number(v) >= 0 ? colors.profit : colors.loss)}>{signed(Number(v))}</Text>
              </View>
            ))}
            <View style={styles.line} />
            <View style={styles.deltaRow}>
              <Text style={font(700, 15)}>{money.profit < 0 ? 'Rugi' : 'Untung'}</Text>
              <Text style={font(800, 20, money.profit < 0 ? colors.loss : colors.profit)}>
                {formatRupiah(Math.abs(money.profit))}
              </Text>
            </View>
          </Card>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

/** Ditambah | Dipotong | Terpisah — pilihan kecil di bawah Admin. */
function Mini({ value, onChange }: { value: AdminMode; onChange: (m: AdminMode) => void }) {
  const options: { mode: AdminMode; label: string }[] = [
    { mode: 'add', label: 'Ditambah' },
    { mode: 'cut', label: 'Dipotong' },
    { mode: 'apart', label: 'Terpisah' },
  ];
  return (
    <View style={styles.mini} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.mode === value;
        return (
          <Pressable
            key={o.label}
            onPress={() => onChange(o.mode)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.miniItem, on && styles.miniOn]}
          >
            <Text style={font(600, 13, on ? colors.ink : colors.muted)}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  block: { paddingBottom: 14, gap: 2 },
  discNote: { paddingHorizontal: 16, paddingBottom: 14, textAlign: 'right' },
  payLabel: { paddingHorizontal: 8 },
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 60 },
  platformValue: { flex: 1, textAlign: 'right' },
  note: { height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 0 },
  summary: { paddingHorizontal: 20, paddingVertical: 14, gap: 4 },
  deltaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  line: { height: 1, backgroundColor: colors.line, marginVertical: 6 },
  mini: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: radius.pill, padding: 3, gap: 3, marginHorizontal: 16 },
  miniItem: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  miniOn: { backgroundColor: colors.card },
});
