import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { Pressable } from '../components/Pressable';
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
import { QRIS } from '../lib/platforms';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { lastPairFee, recordTransfer, type Placed } from '../lib/sales';
import {
  adminFor,
  defaultFee,
  findPlatform,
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
  /** Pilihan hari untuk catatan pengganti. */
  dayChoice?: ReactNode;
  placed?: Placed;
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

const MODE_OPTIONS: { value: AdminMode; label: string }[] = [
  { value: 'add', label: 'Ditambah' },
  { value: 'cut', label: 'Dipotong' },
  { value: 'apart', label: 'Terpisah' },
];

const TRANSFER_ONLY = [QRIS];

type Pay = 'cash' | 'debt';
const PAY_OPTIONS: { value: Pay; label: string }[] = [
  { value: 'cash', label: 'Tunai' },
  { value: 'debt', label: 'Utang' },
];

const num = (s: string) => Number(s || 0);

/**
 * Transfer & Tarik tunai (halaman penuh, keputusan Nuril 20 Des).
 * Dicatat SESUDAH transaksi selesai. Admin & biaya bank terisi otomatis, tetap bisa diubah.
 */
export function TransferScreen({ kind: initialKind, bizId, uid, wallets, tariff, discounts, dayChoice, placed, onClose, onSaved }: Props) {
  const visible = initialKind !== null;
  const [kind, setKind] = useState<TrxKind>('transfer');
  const [nominal, setNominal] = useState('');
  const [admin, setAdmin] = useState('');
  const [mode, setMode] = useState<AdminMode>('add');
  const [adminPick, setAdminPick] = useState(CASH_WALLET);
  const [walletId, setWalletId] = useState('');
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [fee, setFee] = useState('');
  const [cashback, setCashback] = useState('');
  const [note, setNote] = useState('');
  const [pay, setPay] = useState<Pay>('cash');
  const [debtor, setDebtor] = useState('');
  const [down, setDown] = useState('');
  const [downTo, setDownTo] = useState(CASH_WALLET);
  const [discKey, setDiscKey] = useState('none');
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(false);
  const keyboard = useKeyboardOpen();
  const { height } = useWindowDimensions();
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
    setCashback('');
    setNote('');
    setPay('cash');
    setDebtor('');
    setDown('');
    setDownTo(CASH_WALLET);
    setDiscKey('none');
    setPicking(false);
    setMore(false);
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
  const input: TrxInput = { kind, nominal: n, admin: num(admin), cut: mode === 'cut', fee: num(fee), walletId: wallet?.id ?? '', discount, ...(kind === 'transfer' && cashback ? { cashback: num(cashback) } : {}), ...(kind === 'transfer' && pay === 'debt' ? { debtor } : {}), ...(mode === 'apart' ? { adminTo } : {}) };
  const owed = isOwed(input);
  const apart = isApart(input);
  const money = trxMoney(input);
  const short = shortage(input, wallet, cash);
  const transfer = kind === 'transfer';
  const downNum = owed ? num(down) : 0;
  const downWallet = wallets?.find((w) => w.id === downTo);
  // Tiga angka untuk dicocokkan sebelum Simpan, selalu di atas tombolnya (video Nuril 26 Des: dulu harus digulir).
  const bankFee = num(fee);
  const check: { label: string; value: number; color?: string; extra: string[] }[] = [
    {
      label: transfer ? (owed ? 'Masuk bon' : 'Pelanggan bayar') : 'Pelanggan kirim',
      value: money.customerPays - downNum,
      extra: [downNum ? `+ dibayar ${formatNumber(downNum)}` : '', apart ? `+ admin ${formatNumber(money.charged)}` : '', !transfer && bankFee ? `− biaya ${formatNumber(bankFee)}` : ''],
    },
    { label: transfer ? 'Kamu kirim' : 'Kamu serahkan', value: money.customerGets, extra: [transfer && bankFee ? `+ biaya ${formatNumber(bankFee)}` : ''] },
    { label: money.profit < 0 ? 'Rugi' : 'Untung', value: Math.abs(money.profit), color: money.profit < 0 ? colors.loss : colors.profit, extra: [money.cashback ? `+ cashback ${formatNumber(money.cashback)}` : ''] },
  ];
  const tight = keyboard && height < 700; // HP kecil: keyboard terbuka, isian didahulukan
  const extras = [note.trim(), discount ? `diskon ${formatNumber(discount)}` : ''].filter(Boolean).join(' · ');

  const save = () => {
    const err = validateTrx(input, platform) ?? downError(money.customerPays, downNum, downWallet?.id);
    if (err || !platform || !wallets) return Alert.alert('Periksa lagi', err ?? 'Dompet belum dimuat.');
    try {
      const res = recordTransfer({ ...placed, ...input, businessId: bizId, cashierUid: uid, platform, pair, note, wallets, ...(downNum && downWallet ? { down: { amount: downNum, wallet: downWallet } } : {}) });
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
      footer={
        <>
          {tight ? null : (
            <View style={styles.strip} accessibilityLiveRegion="polite">
              {check.map((c) => (
                <View key={c.label} style={styles.flex}>
                  <Text style={font(500, 12.5, colors.muted)} numberOfLines={1}>{c.label}</Text>
                  <Text style={font(800, 18, n > 0 ? (c.color ?? colors.ink) : colors.muted)} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(n > 0 ? c.value : 0)}</Text>
                  {n > 0 ? c.extra.filter(Boolean).map((e) => (
                    <Text key={e} style={font(600, 12, colors.muted)} numberOfLines={1}>{e}</Text>
                  )) : null}
                </View>
              ))}
            </View>
          )}
          <PillButton title="Simpan" onPress={save} disabled={!choices.length} />
        </>
      }
      overlay={
        picking ? (
          <PlatformSheet
            title={transfer ? 'Pilih tujuan' : 'Pilih asal uang'}
            value={platform}
            extra={transfer ? TRANSFER_ONLY : undefined}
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
        {dayChoice}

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
            <Mini options={MODE_OPTIONS} value={mode} onChange={setMode} style={styles.modes} />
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
            info="Biaya yang dipotong bank atau e-wallet dari dompetmu. Terisi otomatis: sesama platform dan QRIS 0, antarbank 2.500 (BI-FAST), selain itu biaya terakhir untuk pasangan yang sama. Mengurangi untung."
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
          {transfer ? (
            <>
              <Divider />
              <FormRow
                label="Cashback"
                sub={wallet ? `Masuk ke ${findPlatform(wallet.name)?.short ?? wallet.name}` : undefined}
                info="Cashback yang langsung masuk ke saldo saat transfer. Menambah untung transfer ini. Koin atau poin jangan dicatat. Kalau cairnya belakangan, catat di Dompet, Catat bunga / cashback."
              >
                <MoneyInput value={cashback} onChangeText={setCashback} accessibilityLabel="Cashback" />
              </FormRow>
              <Divider />
              <FormRow label="Pelanggan bayar">
                <Mini options={PAY_OPTIONS} value={pay} onChange={setPay} style={styles.pays} />
              </FormRow>
            </>
          ) : null}
        </Card>

        {transfer ? (
          <>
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

        <Card>
          <Pressable
            onPress={() => setMore((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: more }}
            style={({ pressed }) => [styles.platformRow, pressed && { backgroundColor: colors.pressed }]}
          >
            <Text style={font(600, 15)}>{owed ? 'Catatan bon, diskon' : transfer ? 'Nama penerima, diskon' : 'Catatan, diskon'}</Text>
            {/* Terlipat tetapi terisi: isinya tetap terlihat. */}
            <Text style={[font(600, 13.5, colors.muted), styles.platformValue]} numberOfLines={1}>{more ? '' : extras}</Text>
            <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
          </Pressable>
        </Card>
        {more ? (
          <>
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
          </>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

/** Pilihan kecil di dalam kartu: Ditambah | Dipotong | Terpisah, dan Tunai | Utang. */
function Mini<T extends string>({ options, value, onChange, style }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; style: ViewStyle }) {
  return (
    <View style={[styles.mini, style]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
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
  body: { paddingHorizontal: 16, paddingBottom: 6, gap: 12 },
  block: { paddingBottom: 14, gap: 2 },
  discNote: { paddingHorizontal: 16, paddingBottom: 14, textAlign: 'right' },
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 60 },
  platformValue: { flex: 1, textAlign: 'right' },
  note: { height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 0 },
  flex: { flex: 1 },
  strip: { flexDirection: 'row', gap: 10, backgroundColor: colors.card, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 11 },
  mini: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: radius.pill, padding: 3, gap: 3 },
  modes: { marginHorizontal: 16 },
  pays: { width: 184 },
  miniItem: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  miniOn: { backgroundColor: colors.card },
});
