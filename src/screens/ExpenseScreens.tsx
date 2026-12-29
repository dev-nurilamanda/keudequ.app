import { Ionicons } from '@expo/vector-icons';
import { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { Select } from '../components/Select';
import { WalletSelect } from '../components/WalletSelect';
import { setExpenseTypes, type Business } from '../lib/business';
import { addExpenseType, expenseSummary, expenseTypes, feeSource, validateExpense, type ExpenseRow } from '../lib/expenses';
import { formatNumber, formatRupiah } from '../lib/format';
import { formatDay, formatWhen } from '../lib/reports';
import { calendarKey, dayKey } from '../lib/day';
import { recordExpense, voidExpense } from '../lib/walletStore';
import { shiftMonth, type Journal, type Wallet } from '../lib/wallets';
import { colors, font, pressedBg, pressedScale, radius, type } from '../theme';

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);
const TIME = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' });
const MONTH_LONG = new Intl.DateTimeFormat('id-ID', { month: 'long' });
const asDate = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1);
export const monthShort = (m: string) => MONTH.format(asDate(m)).replace('.', '');
const monthName = (m: string) => MONTH_LONG.format(asDate(m));

type IconName = keyof typeof Ionicons.glyphMap;
const ICON: Record<string, IconName> = {
  sewa: 'storefront-outline',
  listrik: 'flash-outline',
  internet: 'wifi-outline',
  gaji: 'people-outline',
  perlengkapan: 'bag-handle-outline',
  transport: 'car-outline',
  perbaikan: 'construct-outline',
  fee: 'swap-horizontal-outline',
};
const iconOf = (typeId: string): IconName => ICON[typeId] ?? 'receipt-outline';

/** Tab Pengeluaran: kartu hitam (bulan di dalamnya), batang per jenis, baris per hari. */
export const ExpensePage = memo(function ExpensePage({
  business,
  uid,
  isOwner,
  journals,
  error,
  wallets,
  today,
}: {
  business: Business;
  uid: string;
  isOwner: boolean;
  journals: Journal[] | null;
  error: string | null;
  wallets: Wallet[];
  today: string;
}) {
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState<ExpenseRow | null>(null);
  const [toast, setToast] = useState('');
  const types = expenseTypes(business.expenseTypes);
  const s = journals ? expenseSummary(journals, month, types) : null;
  const atNow = month >= thisMonth;
  const max = Math.max(1, ...(s?.byType.map((t) => t.amount) ?? [1]));
  const nameOf = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? '';
  const groups: { day: string; rows: ExpenseRow[] }[] = [];
  for (const r of s?.rows ?? []) {
    const g = groups[groups.length - 1];
    const date = calendarKey(new Date(r.j.at));
    if (g && g.day === date) g.rows.push(r);
    else groups.push({ day: date, rows: [r] });
  }
  const say = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  return (
    <Screen title="Pengeluaran">
      <BottomEdge
        footer={
          <View style={styles.footer}>
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { backgroundColor: pressedBg(colors.mint), ...pressedScale }]}>
              <Ionicons name="bag-handle-outline" size={18} color={colors.ink} />
              <Text style={font(700, 14.5, colors.ink)}>Catat pengeluaran</Text>
            </Pressable>
          </View>
        }
      >
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <Text style={[font(500, 14, colors.heroMuted), styles.flex]}>Beban operasional</Text>
                <View style={styles.monthNav}>
                  <Pressable onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bulan sebelumnya">
                    <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
                  </Pressable>
                  <Text style={font(700, 13, '#FFFFFF')}>{monthShort(month)}</Text>
                  <Pressable
                    onPress={() => !atNow && setMonth(shiftMonth(month, 1))}
                    disabled={atNow}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Bulan berikutnya"
                    style={atNow && { opacity: 0.3 }}
                  >
                    <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              </View>
              <Text style={[font(800, 28, '#FFFFFF'), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(s?.total ?? 0)}
              </Text>
            </View>

            {toast ? <Text style={[font(600, 13, colors.profit), styles.center]}>{toast}</Text> : null}

            {error ? (
              <Text style={[font(600, 14, colors.loss), styles.pad]}>Gagal dimuat: {error}</Text>
            ) : !s ? (
              <ActivityIndicator style={styles.loading} color={colors.ink} />
            ) : s.rows.length === 0 ? (
              <Text style={[type.caption, styles.center]}>Belum ada pengeluaran pada {monthName(month)}.</Text>
            ) : (
              <>
                {s.byType.length ? (
                  <Card style={styles.bars}>
                    {s.byType.map((t) => (
                      <View key={t.id} style={styles.bar}>
                        <View style={styles.barTop}>
                          <Text style={[font(600, 14), styles.flex]} numberOfLines={1}>{t.name}</Text>
                          <Text style={font(600, 14)}>{formatNumber(t.amount)}</Text>
                        </View>
                        <View style={styles.track}>
                          <View style={[styles.fill, { width: `${Math.max(2, (t.amount / max) * 100)}%` }]} />
                        </View>
                      </View>
                    ))}
                  </Card>
                ) : null}
                {groups.map((g) => (
                  <View key={g.day}>
                    <Text style={[type.section, styles.section]}>{g.day === today ? `Hari ini, ${formatDay(g.day)}` : formatDay(g.day)}</Text>
                    <Card>
                      {g.rows.map((r, i) => {
                        const sub = [
                          TIME.format(new Date(r.j.at)),
                          r.voided ? 'Batal (salah catat)' : r.j.kind === 'move' ? moveLabel(r.j) : r.j.note,
                          !r.voided && r.j.by && r.j.by !== business.ownerUid ? 'oleh kasir' : '',
                          r.j.pending ? 'belum terkirim' : '',
                        ].filter(Boolean);
                        return (
                          <View key={r.j.id}>
                            {i ? <Divider /> : null}
                            <Pressable
                              onPress={() => setDetail(r)}
                              accessibilityRole="button"
                              style={({ pressed }) => [styles.row, r.voided && styles.voided, pressed && { backgroundColor: colors.pressed }]}
                            >
                              <View style={styles.icon}>
                                <Ionicons name={iconOf(r.typeId)} size={18} color={colors.ink} />
                              </View>
                              <View style={styles.flex}>
                                <Text style={font(600, 14.5)} numberOfLines={1}>{r.name}</Text>
                                <Text style={font(500, 12, colors.muted)} numberOfLines={2}>{sub.join(' · ')}</Text>
                              </View>
                              <View style={styles.right}>
                                <Text style={[font(700, 14.5, colors.loss), r.voided && styles.strike]}>−{formatNumber(r.amount)}</Text>
                                <Text style={font(500, 12, colors.muted)} numberOfLines={1}>{nameOf(r.walletId)}</Text>
                              </View>
                            </Pressable>
                          </View>
                        );
                      })}
                    </Card>
                  </View>
                ))}
              </>
            )}
            <Text style={[type.caption, styles.center]}>Biaya admin dari Pindah saldo masuk otomatis — tidak perlu dicatat dua kali.</Text>
          </ScrollView>
        )}
      </BottomEdge>

      <ExpenseSheet
        visible={adding}
        business={business}
        uid={uid}
        isOwner={isOwner}
        wallets={wallets}
        onClose={() => setAdding(false)}
        onDone={(msg) => {
          setAdding(false);
          setMonth(thisMonth);
          say(msg);
        }}
      />
      <ExpenseDetailSheet
        row={detail}
        business={business}
        uid={uid}
        isOwner={isOwner}
        walletName={nameOf(detail?.walletId ?? null)}
        onClose={() => setDetail(null)}
        onDone={(msg) => {
          setDetail(null);
          say(msg);
        }}
      />
    </Screen>
  );
});

const ADD = '__add';

/** Lembar "Catat pengeluaran": Jenis (dropdown, pemilik bisa menambah), Jumlah, Dibayar dari, catatan. */
function ExpenseSheet({
  visible,
  business,
  uid,
  isOwner,
  wallets,
  onClose,
  onDone,
}: {
  visible: boolean;
  business: Business;
  uid: string;
  isOwner: boolean;
  wallets: Wallet[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const list = wallets.filter((w) => w.active);
  const [typeId, setTypeId] = useState<string | undefined>();
  const [wid, setWid] = useState<string | undefined>();
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [newType, setNewType] = useState<string | null>(null);
  const types = expenseTypes(business.expenseTypes);

  useEffect(() => {
    if (!visible) return;
    setTypeId(undefined);
    setWid(list.find((w) => w.kind === 'cash')?.id);
    setAmt('');
    setNote('');
    setNewType(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const a = Number(amt || 0);
  const w = list.find((x) => x.id === wid);
  const t = types.find((x) => x.id === typeId);
  const short = w && a > w.balance;
  const options = [
    ...types.map((x) => ({ value: x.id, title: x.name })),
    ...(isOwner ? [{ value: ADD, title: '+ Tambah jenis' }] : []),
  ];
  const preview = w ? `${w.name} ${a ? `−${formatNumber(a)} ` : ''}· masuk Beban operasional ${monthName(dayKey().slice(0, 7))}` : ' ';

  const addType = () => {
    const id = `c${Date.now().toString(36)}`;
    const r = addExpenseType(business.expenseTypes, newType ?? '', id);
    if (r.error || !r.list) return Alert.alert('Periksa lagi', r.error ?? '');
    setExpenseTypes(business.id, r.list).catch(warn('Gagal menyimpan jenis'));
    setTypeId(id);
    setNewType(null);
  };

  const save = () => {
    const err = validateExpense(t?.id, w, a);
    if (err || !t || !w) return Alert.alert('Periksa lagi', err ?? '');
    recordExpense(business.id, uid, t, w, a, note).catch(warn('Gagal menyimpan'));
    onDone(`${t.name} ${formatRupiah(a)} dicatat`);
  };

  return (
    <BottomSheet visible={visible} title="Catat pengeluaran" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} />}>
      <Card>
        <Select
          label="Jenis"
          options={options}
          value={typeId}
          placeholder="Pilih jenis"
          onChange={(v) => (v === ADD ? setNewType('') : (setTypeId(v), setNewType(null)))}
        />
        {newType !== null ? (
          <View style={styles.addRow}>
            <TextInput
              value={newType}
              onChangeText={setNewType}
              placeholder="Nama jenis baru, mis. Iuran keamanan"
              placeholderTextColor={colors.muted}
              maxLength={30}
              autoFocus
              style={[font(500, 15), styles.addInput]}
            />
            <Pressable onPress={addType} accessibilityRole="button" style={styles.addBtn}>
              <Text style={font(700, 14, '#FFFFFF')}>Tambah</Text>
            </Pressable>
          </View>
        ) : null}
        <Divider />
        <FormRow label="Jumlah" info="Uang yang keluar untuk menjalankan usaha (sewa, listrik, gaji…). Mengurangi untung bersih dan saldo dompet. Ambil pribadi bukan pengeluaran — catat lewat Uang pemilik.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah" />
        </FormRow>
        <Divider />
        <WalletSelect label="Dibayar dari" wallets={list} value={wid} onChange={setWid} />
        {short ? <Text style={[font(600, 13, colors.loss), styles.warn]}>Saldo {w.name} hanya {formatRupiah(w.balance)}.</Text> : null}
      </Card>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Catatan (opsional), mis. Token 300 kWh"
        placeholderTextColor={colors.muted}
        maxLength={200}
        style={[font(500, 15), styles.noteInput]}
      />
      <Text style={[type.caption, styles.note]}>{preview}</Text>
    </BottomSheet>
  );
}

/** Rincian satu pengeluaran. Salah catat → pemilik membatalkan (jurnal balik), bukan menghapus. */
function ExpenseDetailSheet({
  row,
  business,
  uid,
  isOwner,
  walletName,
  onClose,
  onDone,
}: {
  row: ExpenseRow | null;
  business: Business;
  uid: string;
  isOwner: boolean;
  walletName: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const r = row;
  const canVoid = !!r && isOwner && r.j.kind === 'expense' && !r.voided;
  const confirm = () => {
    if (!r) return;
    Alert.alert('Batalkan pengeluaran ini?', `${formatRupiah(r.amount)} kembali ke ${walletName}. Catatan tetap ada, dicoret sebagai jejak.`, [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Batalkan',
        style: 'destructive',
        onPress: () => {
          voidExpense(business.id, uid, r.j).catch(warn('Gagal membatalkan'));
          onDone(`${r.name} dibatalkan, ${formatRupiah(r.amount)} kembali ke ${walletName}`);
        },
      },
    ]);
  };
  const move = r?.j.kind === 'move' ? feeSource(r.j) : null;
  const note = move ? move.note : r?.j.note;
  const by = !r?.j.by ? '—' : r.j.by === business.ownerUid ? 'Pemilik' : 'Kasir';
  return (
    <BottomSheet
      visible={!!r}
      title={r?.name ?? ''}
      onClose={onClose}
      footer={canVoid ? <PillButton title="Batalkan pengeluaran" variant="danger" onPress={confirm} /> : undefined}
    >
      {r ? (
        <>
          <Text style={[font(800, 30, colors.loss), styles.centerBig, r.voided && styles.strike]}>−{formatRupiah(r.amount)}</Text>
          <Card>
            <KV k="Waktu" v={`${formatWhen(r.j.at)}`} />
            <Divider />
            <KV k="Dibayar dari" v={walletName || '—'} />
            {r.j.kind === 'move' ? (
              <>
                <Divider />
                <KV k="Untuk" v={move?.to ? `Pindah ${formatNumber(move.amount)} ke ${move.to}` : 'Pindah saldo'} />
                {move?.by ? (
                  <>
                    <Divider />
                    <KV k="Dipotong oleh" v={move.by} />
                  </>
                ) : null}
              </>
            ) : null}
            {note ? (
              <>
                <Divider />
                <KV k="Catatan" v={note} />
              </>
            ) : null}
            <Divider />
            <KV k="Dicatat oleh" v={by} />
            {r.voided ? (
              <>
                <Divider />
                <KV k="Status" v="Dibatalkan (salah catat)" />
              </>
            ) : null}
          </Card>
          <Text style={[type.caption, styles.note]}>
            {r.j.kind === 'move'
              ? 'Biaya ini tercatat otomatis dari Pindah saldo.'
              : r.voided
                ? 'Sudah dibatalkan: uang sudah kembali ke dompet, catatan tetap ada sebagai jejak.'
                : isOwner
                  ? 'Salah catat? Dibatalkan, bukan dihapus: uang kembali ke dompet, catatan tetap ada dicoret sebagai jejak.'
                  : 'Salah catat? Minta pemilik membatalkannya.'}
          </Text>
        </>
      ) : null}
    </BottomSheet>
  );
}

/** "ShopeePay → WeKios": biaya admin itu untuk pindah ke mana. */
const moveLabel = (j: Journal) => {
  const m = feeSource(j);
  return m.from && m.to ? `${m.from} → ${m.to}` : 'Pindah saldo';
};

function KV({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <Text style={font(500, 14.5, colors.muted)}>{k}</Text>
      <Text style={[font(600, 14.5), styles.kvValue]}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 10 },
  hero: { borderRadius: radius.card, backgroundColor: colors.ink, paddingVertical: 18, paddingHorizontal: 20, gap: 6 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#22282E', borderRadius: 18, paddingVertical: 6, paddingHorizontal: 10 },
  tight: { letterSpacing: -0.5 },
  flex: { flex: 1, gap: 2 },
  center: { textAlign: 'center', marginTop: 8 },
  centerBig: { textAlign: 'center', paddingVertical: 4 },
  pad: { paddingHorizontal: 8, paddingVertical: 4 },
  loading: { marginTop: 24 },
  bars: { paddingVertical: 8 },
  bar: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  barTop: { flexDirection: 'row', gap: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.field },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
  section: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  voided: { opacity: 0.5 },
  strike: { textDecorationLine: 'line-through' },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  action: { height: 50, borderRadius: 25, backgroundColor: colors.mint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  addInput: { flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.field, paddingHorizontal: 16, paddingVertical: 0 },
  addBtn: { height: 44, borderRadius: 22, backgroundColor: colors.profit, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  noteInput: { height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 0 },
  note: { paddingHorizontal: 8 },
  kv: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  kvValue: { flex: 1, textAlign: 'right' },
});
