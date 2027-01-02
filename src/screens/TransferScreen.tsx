import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Keyboard, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomPanel } from '../components/BottomPanel';
import { Card } from '../components/Card';
import { DownPayment } from '../components/DownPayment';
import { DueInline } from '../components/DueDate';
import { Expand } from '../components/Expand';
import { InfoLabel } from '../components/InfoTip';
import { Keypad, SumBar } from '../components/Keypad';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { WalletSelect } from '../components/WalletSelect';
import { downError } from '../lib/bon';
import { dayKey } from '../lib/day';
import { discountOf, discountOptions, fromKey } from '../lib/discount';
import { formatNumber, formatRupiah } from '../lib/format';
import { hasOp, pressPad, solve, sumValue, type PadKey } from '../lib/keypad';
import { QRIS } from '../lib/platforms';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { lastPairFee, recordTransfer, type Placed } from '../lib/sales';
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
import { PlatformList } from './PlatformList';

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

/** Kolom yang sedang diisi keypad. */
type Field = 'nominal' | 'admin' | 'fee' | 'cashback';

const AMOUNTS: { field: Field; label: string }[] = [
  { field: 'admin', label: 'Admin' },
  { field: 'fee', label: 'Biaya bank' },
  { field: 'cashback', label: 'Cashback' },
];

const FEE_INFO = 'Biaya yang dipotong bank atau e-wallet dari dompetmu. Terisi otomatis: sesama platform dan QRIS 0, antarbank 2.500 (BI-FAST), selain itu biaya terakhir untuk pasangan yang sama. Mengurangi untung.';
const CASHBACK_INFO = 'Cashback yang langsung masuk ke saldo saat transfer. Menambah untung transfer ini. Koin atau poin jangan dicatat. Kalau cairnya belakangan, catat di Dompet, Catat bunga / cashback.';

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
  const [due, setDue] = useState('');
  const [down, setDown] = useState('');
  const [downTo, setDownTo] = useState(CASH_WALLET);
  const [discKey, setDiscKey] = useState('none');
  // Halaman pertama: pilih tujuan atau asal uang. Sesudahnya baru nominal dan keypad.
  const [picking, setPicking] = useState(true);
  const [more, setMore] = useState(false);
  const [field, setField] = useState<Field>('nominal');
  // null = kolom baru disentuh, belum diketik (lihat pressPad).
  const [sum, setSum] = useState<string | null>(null);
  // HP pendek: kolom yang diisi digulir sampai terlihat di atas keypad.
  const scroll = useRef<ScrollViewInstance>(null);
  const moreScroll = useRef<ScrollViewInstance>(null);
  const at = useRef({ view: 0, nominal: 0, amounts: 0 });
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
    setDue('');
    setDown('');
    setDownTo(CASH_WALLET);
    setDiscKey('none');
    setPicking(true);
    setMore(false);
    setField('nominal');
    setSum(null);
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
  const extras = [
    MODE_OPTIONS.find((m) => m.value === mode)!.label,
    transfer ? (owed ? `Utang ${debtor.trim()}`.trim() : 'Tunai') : '',
    discount ? `diskon ${formatNumber(discount)}` : '',
    note.trim(),
  ].filter(Boolean).join(' · ');

  const values: Record<Field, string> = { nominal, admin, fee, cashback };
  const active: Field = !transfer && field === 'cashback' ? 'nominal' : field;
  const counting = sum !== null && hasOp(sum);
  const blocked = counting && !!solve(sum).problem;
  const put = (f: Field, v: string) => {
    if (f === 'nominal') return setNominal(v);
    if (f === 'cashback') return setCashback(v);
    if (f === 'admin') {
      adminTouched.current = true;
      return setAdmin(v);
    }
    feeTouched.current = true;
    setFee(v);
  };
  const onKey = (k: PadKey) => {
    const next = pressPad(sum, values[active], k);
    setSum(next);
    if (next !== null) put(active, sumValue(next));
  };
  const focus = (f: Field) => {
    Keyboard.dismiss();
    setSum(null);
    setField(f);
  };
  const reveal = () => {
    const p = at.current;
    scroll.current?.scrollTo({ y: Math.max(0, (active === 'nominal' ? p.nominal : p.amounts) - p.view), animated: true });
  };
  useEffect(reveal, [active]);
  // "Pilihan lain" naik sebagai lembar; angka dan keypad di belakangnya tetap di tempat (Nuril 2 Jan).
  const closeMore = () => {
    Keyboard.dismiss();
    setMore(false);
  };

  const save = () => {
    const err = validateTrx(input, platform) ?? downError(money.customerPays, downNum, downWallet?.id);
    // Nama yang berutang ada di Pilihan lain: dibuka supaya langsung terlihat.
    if (err && owed && !debtor.trim()) setMore(true);
    if (err || !platform || !wallets) return Alert.alert('Periksa lagi', err ?? 'Dompet belum dimuat.');
    try {
      const res = recordTransfer({ ...placed, ...input, businessId: bizId, cashierUid: uid, platform, pair, note, wallets, ...(owed && due ? { due } : {}), ...(downNum && downWallet ? { down: { amount: downNum, wallet: downWallet } } : {}) });
      res.synced.catch((e: Error) => Alert.alert('Server menolak transaksi', e.message));
      rememberWallet(kind, input.walletId);
      onSaved(`${res.title} tercatat · ${owed ? `bon ${debtor.trim()} ${downNum ? 'sisa ' : ''}${formatRupiah(money.customerPays - downNum)}` : `untung ${formatRupiah(money.profit)}`}`);
    } catch (e) {
      Alert.alert('Gagal mencatat', (e as Error).message);
    }
  };

  const ourWallet = (
    <Card>
      {choices.length ? (
        <WalletSelect
          label={transfer ? 'Dari' : 'Masuk ke'}
          wallets={choices}
          value={walletId}
          onChange={(id) => {
            setSum(null);
            setWalletId(id);
          }}
          compact
          short={transfer && !!short}
        />
      ) : (
        <Text style={[font(500, 13.5, colors.loss), styles.warn, styles.empty]}>Belum ada dompet bank atau e-wallet. Tambahkan di tab Dompet.</Text>
      )}
      {short && !transfer ? (
        <Text style={[font(600, 13, colors.loss), styles.warn]}>
          Saldo {short.name} tidak cukup · sisa {formatRupiah(short.balance)}
        </Text>
      ) : null}
    </Card>
  );
  // Kembali dan Ganti: isian yang sudah diketik tetap ada.
  const repick = () => {
    Keyboard.dismiss();
    setSum(null);
    setMore(false);
    setPicking(true);
  };
  const pick = (p: Platform) => {
    Keyboard.dismiss();
    setPlatform(p);
    setField('nominal');
    setPicking(false);
  };

  return (
    <Sheet
      visible={visible}
      title={picking ? 'Transfer & tarik tunai' : transfer ? 'Transfer' : 'Tarik tunai'}
      onClose={more ? closeMore : picking ? onClose : repick}
      overlay={more ? (
        <BottomPanel
          title="Pilihan lain"
          scrollRef={moreScroll}
          onClose={closeMore}
          footer={<PillButton title="Selesai" onPress={closeMore} style={styles.doneMore} />}
        >
          <View style={styles.open}>
            <View style={styles.block}>
              <InfoLabel
                label="Admin"
                info={`Ditambah: pelanggan membayar nominal + admin. Dipotong: admin diambil dari nominal. Terpisah: ${transfer ? 'pelanggan membayar pas nominalnya, kamu mengirim pas' : 'yang dikirim dan diterima sama-sama pas'}, admin dibayar sendiri.`}
              />
              <Mini options={MODE_OPTIONS} value={mode} onChange={setMode} />
            </View>
            {apart ? (
              <Expand
                label="Admin masuk ke"
                options={adminWallets.map((w) => ({ value: w.id, title: w.name, sub: w.id === CASH_WALLET ? undefined : `saldo ${formatNumber(w.balance)}` }))}
                value={adminTo}
                onChange={setAdminPick}
              />
            ) : null}
            {transfer ? (
              <View style={styles.block}>
                <Text style={font(600, 15)}>Pelanggan bayar</Text>
                <Mini options={PAY_OPTIONS} value={pay} onChange={setPay} />
              </View>
            ) : null}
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
            {owed ? <DueInline today={dayKey()} value={due} onChange={setDue} /> : null}
            {owed && wallets ? (
              <DownPayment owed={money.customerPays} value={down} onChange={setDown} walletId={downTo} onWallet={setDownTo} wallets={wallets} inline />
            ) : null}
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={transfer ? 'Nama penerima (opsional)' : 'Catatan (opsional)'}
              placeholderTextColor={colors.muted}
              maxLength={200}
              style={[font(500, 15), styles.note]}
            />
            <Expand label="Diskon" options={discountOptions(discounts, true)} value={discKey} onChange={setDiscKey} onOpened={() => moreScroll.current?.scrollToEnd({ animated: true })} />
            {discount ? (
              <Text style={[font(500, 12.5, colors.muted), styles.discNote]}>
                Admin {formatNumber(num(admin))} − diskon {formatNumber(discount)} = {formatNumber(money.charged)}
              </Text>
            ) : null}
            <View style={styles.about}>
              <InfoLabel label="Tentang Biaya bank" style={font(500, 13.5, colors.muted)} info={FEE_INFO} />
              {transfer ? <InfoLabel label="Tentang Cashback" style={font(500, 13.5, colors.muted)} info={CASHBACK_INFO} /> : null}
            </View>
          </View>
        </BottomPanel>
      ) : undefined}
      footer={picking ? undefined : (
        <>
          {counting ? <SumBar sum={sum} /> : tight ? null : (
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
          {keyboard ? null : <Keypad onKey={onKey} height={height >= 780 ? 44 : height >= 680 ? 42 : 38} />}
          <PillButton title="Simpan" onPress={save} disabled={!choices.length || blocked} />
        </>
      )}
    >
      {picking ? (
        <View style={styles.pick}>
          <View style={styles.kinds}>
            <SegmentedControl
              compact
              options={KIND_OPTIONS}
              value={kind}
              onChange={(k) => {
                setKind(k);
                setPlatform(null); // tujuan dan asal uang bukan hal yang sama
              }}
            />
          </View>
          <PlatformList value={platform} extra={transfer ? TRANSFER_ONLY : undefined} hint={transfer ? 'Pilih tujuan transfer' : 'Pilih asal uangnya'} onPick={pick} />
        </View>
      ) : (
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          onLayout={(e) => {
            at.current.view = e.nativeEvent.layout.height;
            reveal();
          }}
        >
          {dayChoice}

          <Pressable
            onPress={() => focus('nominal')}
            onLayout={({ nativeEvent: { layout: l } }) => (at.current.nominal = l.y + l.height)}
            accessibilityRole="button"
            accessibilityState={{ selected: active === 'nominal' }}
            accessibilityLabel={`Nominal ${formatRupiah(n)}`}
            style={[styles.nominal, height >= 700 && styles.nominalTall, active === 'nominal' && styles.on]}
          >
            <View style={styles.party}>
              <Text style={font(500, 14, colors.muted)}>{transfer ? 'Ke' : 'Dari'}</Text>
              <Text style={[font(700, 15.5), styles.flex]} numberOfLines={1}>{platform?.name}</Text>
              <Pressable onPress={repick} hitSlop={14} accessibilityRole="button" accessibilityLabel={transfer ? 'Ganti tujuan' : 'Ganti asal uang'}>
                <Text style={font(600, 13.5, colors.profit)}>Ganti</Text>
              </Pressable>
            </View>
            <View style={styles.line}>
              <Text style={font(700, 18, colors.muted)}>Rp </Text>
              <Text style={font(800, 34, n ? colors.ink : colors.muted)} numberOfLines={1}>{formatNumber(n)}</Text>
              {active === 'nominal' ? <View style={styles.caret} /> : null}
            </View>
          </Pressable>
          {ourWallet}

          <View
            style={styles.amounts}
            onLayout={({ nativeEvent: { layout: l } }) => {
              at.current.amounts = l.y + l.height;
            }}
          >
            {(transfer ? AMOUNTS : AMOUNTS.slice(0, 2)).map((a) => {
              const on = active === a.field;
              return (
                <Pressable
                  key={a.field}
                  onPress={() => focus(a.field)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${a.label} ${formatRupiah(num(values[a.field]))}`}
                  style={styles.amount}
                >
                  <Text style={font(500, 12.5, colors.muted)} numberOfLines={1}>{a.label}</Text>
                  <View style={[styles.box, on && styles.on]}>
                    <Text style={[font(700, 16, num(values[a.field]) ? colors.ink : colors.muted), styles.boxText]} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(num(values[a.field]))}</Text>
                    {on ? <View style={[styles.caret, styles.caretSmall]} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Card>
            <Pressable
              onPress={() => {
                setSum(null);
                setMore(true);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
            >
              <Text style={font(600, 15)}>Pilihan lain</Text>
              {/* Yang sudah dipilih tetap terlihat. */}
              <Text style={[font(600, 13.5, colors.muted), styles.rowValue]} numberOfLines={1}>{extras}</Text>
              <Ionicons name="chevron-expand" size={20} color={colors.muted} />
            </Pressable>
          </Card>
        </ScrollView>
      )}
    </Sheet>
  );
}

/** Pilihan kecil di dalam kartu: Ditambah | Dipotong | Terpisah, dan Tunai | Utang. */
function Mini<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.mini} accessibilityRole="radiogroup">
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
  body: { paddingHorizontal: 16, paddingBottom: 6, gap: 8 },
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  empty: { paddingTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 50 },
  rowValue: { flex: 1, textAlign: 'right' },
  nominal: { backgroundColor: colors.card, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 6, borderWidth: 2, borderColor: colors.card },
  nominalTall: { paddingVertical: 14, gap: 6 },
  party: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pick: { flex: 1, gap: 8 },
  kinds: { paddingHorizontal: 16 },
  on: { borderColor: colors.ink },
  line: { flexDirection: 'row', alignItems: 'center' },
  caret: { width: 2, height: 30, marginLeft: 2, borderRadius: 1, backgroundColor: colors.profit },
  caretSmall: { height: 18 },
  amounts: { backgroundColor: colors.card, borderRadius: radius.card, flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 12 },
  amount: { flex: 1, gap: 4 },
  box: { flexDirection: 'row', alignItems: 'center', height: 42, borderRadius: 21, backgroundColor: colors.field, paddingHorizontal: 12, borderWidth: 2, borderColor: colors.field },
  boxText: { flex: 1, textAlign: 'right' },
  open: { paddingBottom: 14, gap: 10 },
  block: { paddingHorizontal: 16, gap: 8 },
  doneMore: { marginHorizontal: 16, marginTop: 6 },
  about: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 16 },
  discNote: { paddingHorizontal: 16, textAlign: 'right' },
  note: { height: 50, borderRadius: 25, marginHorizontal: 16, backgroundColor: colors.field, paddingHorizontal: 18, paddingVertical: 0 },
  flex: { flex: 1 },
  strip: { flexDirection: 'row', gap: 8, paddingHorizontal: 6, minHeight: 44 },
  mini: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: radius.pill, padding: 3, gap: 3 },
  miniItem: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  miniOn: { backgroundColor: colors.card },
});
