import { Ionicons } from '@expo/vector-icons';
import { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { DOTS, EyeButton, useEye, type Eye } from '../components/EyeButton';
import { InfoLabel } from '../components/InfoTip';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { formatNumber, formatRupiah } from '../lib/format';
import { formatDay } from '../lib/reports';
import { calendarKey, dayKey } from '../lib/day';
import type { ShareRule } from '../lib/profitShare';
import type { SyncStatus } from '../lib/sync';
import { useOwnerJournal, useWalletJournal, voidIncome } from '../lib/walletStore';
import {
  KIND_HINT,
  canSetOpening,
  describe,
  isLow,
  ownerSummary,
  shiftMonth,
  totalBalance,
  walletRows,
  type Journal,
  type Wallet,
} from '../lib/wallets';
import { SubPage, useTabActive } from '../navigation/tabActive';
import { colors, font, pressedBg, pressedScale, radius, type } from '../theme';
import { OwnerMoneySheet } from './OwnerMoneySheet';
import { IncomeSheet, KIND_ICON, MoveSheet, OpeningSheet, WalletFormSheet } from './WalletSheets';

type Props = {
  bizId: string;
  uid: string;
  isOwner: boolean;
  wallets: Wallet[] | null;
  error: string | null;
  sync: SyncStatus;
  /** Diminta dari Laporan: buka mutasi dompet ini. Objek baru = permintaan baru. */
  request: { id: string } | null;
  /** Diteruskan (bukan dihitung di sini), supaya layar ini ikut berganti hari dan bulan lewat tengah malam. */
  today: string;
  /** Batas Ambil pribadi (Lainnya → Pembagian laba). */
  shareRule: ShareRule;
};

type SheetState =
  | { kind: 'add' }
  | { kind: 'edit'; wallet: Wallet }
  | { kind: 'opening'; wallet: Wallet }
  | { kind: 'move'; from?: string }
  | { kind: 'income'; walletId: string }
  | { kind: 'owner'; walletId?: string }
  | null;

/** Tab Dompet (docs/design/dompet): total uang, daftar dompet, mutasi per dompet, pindah saldo. */
export const WalletsScreen = memo(function WalletsScreen({ bizId, uid, isOwner, wallets, error, sync, request, today, shareRule }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [ownerOpen, setOwnerOpen] = useState(false);
  // Uang pemilik hanya untuk pemilik: berapa yang diambil pemilik bukan urusan kasir.
  const owner = useOwnerJournal(bizId, isOwner);
  const thisMonth = today.slice(0, 7);
  const ownerNow = owner.journals ? ownerSummary(owner.journals, thisMonth) : null;
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState('');
  const eye = useEye();
  const list = wallets ?? [];
  const open = list.find((w) => w.id === openId) ?? null;

  useEffect(() => {
    if (!request) return;
    setOwnerOpen(false);
    setOpenId(request.id);
  }, [request]);

  // Dompet yang sedang dibuka baru saja dihapus → kembali ke daftar.
  const gone = !!openId && !!wallets && !open;
  useEffect(() => {
    if (gone) setOpenId(null);
  }, [gone]);

  const tabActive = useTabActive();
  // Tombol kembali HP: tutup mutasi / Uang pemilik dulu, bukan keluar aplikasi.
  // Hanya bila tab ini yang terlihat (tab lain tetap ter-mount di belakang).
  useEffect(() => {
    if (!tabActive || (!openId && !ownerOpen)) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpenId(null);
      setOwnerOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [openId, ownerOpen, tabActive]);

  const done = (msg: string) => {
    setSheet(null);
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const sheets = (
    <>
      <WalletFormSheet
        visible={sheet?.kind === 'add' || sheet?.kind === 'edit'}
        bizId={bizId}
        uid={uid}
        wallet={sheet?.kind === 'edit' ? sheet.wallet : null}
        wallets={list}
        onClose={() => setSheet(null)}
      />
      <OpeningSheet
        visible={sheet?.kind === 'opening'}
        bizId={bizId}
        uid={uid}
        wallet={sheet?.kind === 'opening' ? sheet.wallet : null}
        onClose={() => setSheet(null)}
      />
      <MoveSheet
        visible={sheet?.kind === 'move'}
        bizId={bizId}
        uid={uid}
        wallets={list}
        initialFrom={sheet?.kind === 'move' ? sheet.from : undefined}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <IncomeSheet
        visible={sheet?.kind === 'income'}
        bizId={bizId}
        uid={uid}
        wallet={sheet?.kind === 'income' ? (list.find((w) => w.id === sheet.walletId) ?? null) : null}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <OwnerMoneySheet
        visible={sheet?.kind === 'owner'}
        bizId={bizId}
        uid={uid}
        wallets={list}
        rule={shareRule}
        month={thisMonth}
        initialWallet={sheet?.kind === 'owner' ? sheet.walletId : undefined}
        onClose={() => setSheet(null)}
        onDone={done}
      />
    </>
  );

  if (ownerOpen && isOwner) {
    return (
      <SubPage>
        <OwnerDetail
          journals={owner.journals}
          error={owner.error}
          wallets={list}
          toast={toast}
          onBack={() => setOwnerOpen(false)}
          onOwner={() => setSheet({ kind: 'owner' })}
        />
        {sheets}
      </SubPage>
    );
  }

  if (open) {
    return (
      <SubPage>
        <WalletDetail
          bizId={bizId}
          wallet={open}
          eye={eye}
          isOwner={isOwner}
          toast={toast}
          onBack={() => setOpenId(null)}
          onEdit={() => setSheet({ kind: 'edit', wallet: open })}
          onOpening={() => setSheet({ kind: 'opening', wallet: open })}
          onMove={() => setSheet({ kind: 'move', from: open.id })}
          onIncome={() => setSheet({ kind: 'income', walletId: open.id })}
          onUndo={(j) => {
            voidIncome(bizId, uid, j).catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));
            done(`${j.note} dibatalkan`);
          }}
          onOwner={() => setSheet({ kind: 'owner', walletId: open.id })}
        />
        {sheets}
      </SubPage>
    );
  }

  const active = list.filter((w) => w.active && w.kind !== 'goods');
  const goods = list.filter((w) => w.active && w.kind === 'goods');
  const inactive = list.filter((w) => !w.active);

  return (
    <Screen
      title="Dompet"
      aside={
        <>
          <SyncBadge status={sync} quiet />
          {isOwner ? <RoundButton name="add" label="Tambah dompet" onPress={() => setSheet({ kind: 'add' })} /> : null}
        </>
      }
    >
      <BottomEdge
        // Dipaku di bawah (keputusan Nuril 20 Des): rapi, posisinya sama dengan rincian dompet.
        footer={
          isOwner && wallets ? (
            <View style={[styles.buttons, styles.footer]}>
              <ActionButton icon="swap-horizontal" title="Pindah saldo" primary onPress={() => setSheet({ kind: 'move' })} />
              <ActionButton icon="person-outline" title="Uang pemilik" onPress={() => setSheet({ kind: 'owner' })} />
            </View>
          ) : null
        }
      >
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            {error ? (
              <Text style={[font(600, 14, colors.loss), styles.pad]}>Dompet gagal dimuat: {error}</Text>
            ) : !wallets ? (
              <ActivityIndicator style={{ marginTop: 32 }} color={colors.ink} />
            ) : (
              <>
                <View style={styles.hero}>
                  <View style={styles.heroTop}>
                    <Text style={font(500, 14, '#FFFFFF')}>{active.some((w) => w.kind === 'server') ? 'Uang + deposit' : 'Total uang'}</Text>
                    <EyeButton eye={eye} color="#FFFFFF" />
                  </View>
                  <Text style={[font(800, 28, '#FFFFFF'), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
                    {eye.see ? formatRupiah(totalBalance(list)) : DOTS}
                  </Text>
                </View>

                {active.some((w) => !w.opened) && isOwner ? (
                  <Text style={[font(500, 13, colors.debt), styles.pad]}>
                    Ada saldo awal yang belum diisi, jadi Total belum lengkap.
                  </Text>
                ) : null}

                <View style={styles.sectionRow}>
                  <Text style={type.section}>Dompet</Text>
                </View>
                {active.length ? (
                  <Card>
                    {active.map((w, i) => (
                      <View key={w.id}>
                        {i ? <Divider /> : null}
                        <WalletRow wallet={w} see={eye.see} onPress={() => setOpenId(w.id)} />
                      </View>
                    ))}
                  </Card>
                ) : (
                  <Text style={[type.caption, styles.pad]}>Belum ada dompet.</Text>
                )}

                {goods.length ? (
                  <>
                    <Text style={[type.section, styles.sectionTitle]}>Barang</Text>
                    <Card>
                      {goods.map((w, i) => (
                        <View key={w.id}>
                          {i ? <Divider /> : null}
                          <WalletRow wallet={w} see={eye.see} onPress={() => setOpenId(w.id)} />
                        </View>
                      ))}
                    </Card>
                  </>
                ) : null}

                {inactive.length ? (
                  <>
                    <Text style={[type.section, styles.sectionTitle, { color: colors.muted }]}>Tidak aktif</Text>
                    <Card>
                      {inactive.map((w, i) => (
                        <View key={w.id}>
                          {i ? <Divider /> : null}
                          <WalletRow wallet={w} see={eye.see} dim onPress={() => setOpenId(w.id)} />
                        </View>
                      ))}
                    </Card>
                  </>
                ) : null}

                {isOwner ? (
                  <>
                    <Text style={[type.section, styles.sectionTitle]}>Pemilik</Text>
                    <Card>
                      <Pressable
                        onPress={() => setOwnerOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Uang pemilik, diambil bulan ini ${formatNumber(ownerNow?.drawn ?? 0)}`}
                        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
                      >
                        <View style={styles.icon}>
                          <Ionicons name="person-outline" size={19} color={colors.ink} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={font(600, 14.5)}>Uang pemilik</Text>
                          <Text style={font(500, 12, colors.muted)}>Diambil bulan ini</Text>
                        </View>
                        <Text style={font(700, 15, ownerNow?.drawn ? colors.loss : colors.ink)} numberOfLines={1}>
                          {ownerNow ? formatRupiah(ownerNow.drawn) : '…'}
                        </Text>
                        <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                      </Pressable>
                    </Card>
                  </>
                ) : (
                  <Text style={[type.caption, styles.center]}>Hanya pemilik yang bisa mengubah dompet.</Text>
                )}

                {toast ? <Text style={[font(600, 13, colors.profit), styles.center]}>{toast}</Text> : null}
              </>
            )}
          </ScrollView>
        )}
      </BottomEdge>
      {sheets}
    </Screen>
  );
});

function WalletRow({ wallet: w, see, onPress, dim }: { wallet: Wallet; see: boolean; onPress: () => void; dim?: boolean }) {
  const low = isLow(w);
  const sub = `${!w.opened ? 'Saldo awal belum diisi' : low ? 'Saldo menipis' : KIND_HINT[w.kind]} · ${w.code}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${w.name}, saldo ${see ? formatNumber(w.balance) : 'disembunyikan'}, ${sub}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }, dim && { opacity: 0.55 }]}
    >
      <View style={styles.icon}>
        <Ionicons name={KIND_ICON[w.kind]} size={19} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={font(600, 14.5)} numberOfLines={1}>{w.name}</Text>
        <Text style={font(500, 12, low ? colors.loss : !w.opened ? colors.debt : colors.muted)} numberOfLines={1}>{sub}</Text>
      </View>
      <Text style={font(700, 15)} numberOfLines={1}>{see ? formatRupiah(w.balance) : DOTS}</Text>
      <Ionicons name="chevron-forward" size={17} color={colors.muted} />
    </Pressable>
  );
}

/** primary = hijau mint seperti tombol utama tab lain (Nuril 21 Des, draf B); tanpa = putih. */
function ActionButton({ icon, title, primary, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && { backgroundColor: pressedBg(primary ? colors.mint : colors.card), ...pressedScale }]}
    >
      <Ionicons name={icon} size={18} color={colors.ink} />
      <Text style={font(700, 14.5, colors.ink)}>{title}</Text>
    </Pressable>
  );
}

const TIME = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Mutasi satu dompet (docs/design/dompet/2-mutasi.png), dikelompokkan per hari, saldo sesudah tiap mutasi. */
function WalletDetail({
  bizId,
  wallet: w,
  eye,
  isOwner,
  toast,
  onBack,
  onEdit,
  onOpening,
  onMove,
  onIncome,
  onUndo,
  onOwner,
}: {
  bizId: string;
  wallet: Wallet;
  eye: Eye;
  isOwner: boolean;
  toast: string;
  onBack: () => void;
  onEdit: () => void;
  onOpening: () => void;
  onMove: () => void;
  onIncome: () => void;
  /** Batalkan bunga/cashback yang salah catat. */
  onUndo: (j: Journal) => void;
  onOwner: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { journals, error } = useWalletJournal(bizId, w.id);
  const rows = journals ? walletRows(journals, w.id, w.balance) : null;
  // Saldo awal harus ada dulu: tanpa itu seluruh saldonya terhitung sebagai bunga.
  const canIncome = isOwner && w.active && (w.kind === 'bank' || w.kind === 'ewallet') && !!rows && !canSetOpening(w, rows.length);
  const undone = new Set(journals?.filter((j) => j.meta?.act === 'unincome').map((j) => j.ref));
  const askUndo = (j: Journal, amount: number) =>
    Alert.alert(`Batalkan ${j.note.toLowerCase()} ${formatRupiah(amount)}?`, `Saldo ${w.name} berkurang lagi dan untungnya dikoreksi hari ini. Catatannya tetap terlihat.`, [
      { text: 'Jangan', style: 'cancel' },
      { text: 'Batalkan', style: 'destructive', onPress: () => onUndo(j) },
    ]);
  const today = dayKey();
  const groups: { day: string; rows: NonNullable<typeof rows> }[] = [];
  for (const r of rows ?? []) {
    const g = groups[groups.length - 1];
    const date = calendarKey(new Date(r.j.at));
    if (g && g.day === date) g.rows.push(r);
    else groups.push({ day: date, rows: [r] });
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.detailHead}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.detailTitle]} numberOfLines={1} accessibilityRole="header">{w.name}</Text>
        {isOwner ? <RoundButton name="create-outline" label="Ubah dompet" onPress={onEdit} /> : <View style={{ width: 44 }} />}
      </View>
      <BottomEdge
        // Dipaku di bawah, di luar daftar: tidak melompat saat mutasi selesai dimuat (temuan video 42040).
        footer={
          isOwner && w.active ? (
            <View style={[styles.buttons, styles.footer]}>
              <ActionButton icon="swap-horizontal" title="Pindah saldo" primary onPress={onMove} />
              <ActionButton icon="person-outline" title="Uang pemilik" onPress={onOwner} />
            </View>
          ) : null
        }
      >
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <Text style={font(500, 14, '#FFFFFF')}>Saldo saat ini</Text>
                <EyeButton eye={eye} color="#FFFFFF" />
              </View>
              <Text style={[font(800, 28, '#FFFFFF'), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
                {eye.see ? formatRupiah(w.balance) : DOTS}
              </Text>
              <Text style={font(500, 12.5, colors.heroMuted)}>
                {KIND_HINT[w.kind]} · {w.code}
                {w.lowAt ? ` · batas tipis ${formatNumber(w.lowAt)}` : ''}
              </Text>
            </View>

            {canIncome ? (
              <Card>
                <Pressable onPress={onIncome} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
                  <View style={styles.icon}>
                    <Ionicons name="trending-up-outline" size={19} color={colors.ink} />
                  </View>
                  <Text style={[font(600, 14.5), styles.flex]}>Catat bunga / cashback</Text>
                  <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                </Pressable>
              </Card>
            ) : null}

            {isOwner && canSetOpening(w, rows ? rows.length : null) ? (
              <Card style={styles.openCard}>
                <InfoLabel
                  label="Saldo awal belum diisi"
                  info={`Hitung uang di ${w.name} sekarang lalu isi sekali. Tanpa ini, saldo hanya berisi mutasi sejak Dompet dipakai.`}
                />
                <PillButton title="Isi saldo awal" variant="dark" onPress={onOpening} />
              </Card>
            ) : null}

            {toast ? <Text style={[font(600, 13, colors.profit), styles.center]}>{toast}</Text> : null}

            {error ? (
              <Text style={[font(600, 14, colors.loss), styles.pad]}>Mutasi gagal dimuat: {error}</Text>
            ) : !rows ? (
              <ActivityIndicator style={styles.loading} color={colors.ink} />
            ) : rows.length === 0 ? (
              <Text style={[type.caption, styles.center]}>Belum ada mutasi dalam 60 hari terakhir.</Text>
            ) : (
              groups.map((g) => (
                <View key={g.day} style={styles.group}>
                  <Text style={[type.section, styles.sectionTitle]}>
                    {g.day === today ? `Hari ini, ${formatDay(g.day)}` : formatDay(g.day)}
                  </Text>
                  <Card>
                    {g.rows.map((r, i) => {
                      const { title, sub } = describe(r.j, w.id, r.amount);
                      const inn = r.amount > 0;
                      const c = inn ? colors.profit : colors.loss;
                      const income = isOwner && r.j.meta?.act === 'income';
                      const off = undone.has(r.j.id);
                      return (
                        <View key={r.j.id}>
                          {i ? <Divider /> : null}
                          <Pressable
                            disabled={!income || off}
                            onPress={() => askUndo(r.j, r.amount)}
                            style={({ pressed }) => [styles.mut, pressed && { backgroundColor: colors.pressed }]}
                          >
                            <View style={[styles.mutIcon, { backgroundColor: inn ? '#E3F6EC' : '#FDECEA' }]}>
                              <Ionicons name={inn ? 'arrow-down' : 'arrow-up'} size={16} color={c} />
                            </View>
                            <View style={styles.flex}>
                              <Text style={font(600, 14)} numberOfLines={1}>{title}</Text>
                              <Text style={font(500, 12, colors.muted)} numberOfLines={2}>
                                {TIME.format(new Date(r.j.at))}
                                {sub ? ` · ${sub}` : ''}
                                {income ? (off ? ' · sudah dibatalkan' : ' · ketuk untuk batalkan') : ''}
                                {r.j.pending ? ' · belum terkirim' : ''}
                              </Text>
                            </View>
                            <View style={styles.right}>
                              <Text style={font(700, 14.5, c)}>{(inn ? '+' : '−') + formatNumber(Math.abs(r.amount))}</Text>
                              <Text style={font(500, 12, colors.muted)}>saldo {eye.see ? formatNumber(r.after) : DOTS}</Text>
                            </View>
                          </Pressable>
                        </View>
                      );
                    })}
                  </Card>
                </View>
              ))
            )}
          </ScrollView>
        )}
      </BottomEdge>
    </View>
  );
}

const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const monthLabel = (m: string) => MONTH.format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));

/** Akun "Uang pemilik": kartu hitam prive bulan ini, modal masuk, prive sejak awal tahun, dan rinciannya. */
function OwnerDetail({
  journals,
  error,
  wallets,
  toast,
  onBack,
  onOwner,
}: {
  journals: Journal[] | null;
  error: string | null;
  wallets: Wallet[];
  toast: string;
  onBack: () => void;
  onOwner: () => void;
}) {
  const insets = useSafeAreaInsets();
  const thisMonth = dayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const s = journals ? ownerSummary(journals, month) : null;
  const nameOf = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? '';
  const groups: { day: string; rows: NonNullable<typeof s>['rows'] }[] = [];
  for (const r of s?.rows ?? []) {
    const g = groups[groups.length - 1];
    const date = calendarKey(new Date(r.j.at));
    if (g && g.day === date) g.rows.push(r);
    else groups.push({ day: date, rows: [r] });
  }
  const today = dayKey();
  const atNow = month >= thisMonth;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.detailHead}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.detailTitle]} accessibilityRole="header">Uang pemilik</Text>
        <View style={{ width: 44 }} />
      </View>
      <BottomEdge
        footer={
          <View style={[styles.buttons, styles.footer]}>
            <ActionButton icon="person-outline" title="Tambah modal / ambil pribadi" primary onPress={onOwner} />
          </View>
        }
      >
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <View style={styles.monthNav}>
              <Pressable onPress={() => setMonth(shiftMonth(month, -1))} accessibilityRole="button" accessibilityLabel="Bulan sebelumnya" hitSlop={10}>
                <Ionicons name="chevron-back" size={20} color={colors.ink} />
              </Pressable>
              <Text style={[font(700, 15), styles.monthText]}>{monthLabel(month)}</Text>
              <Pressable
                onPress={() => !atNow && setMonth(shiftMonth(month, 1))}
                disabled={atNow}
                accessibilityRole="button"
                accessibilityLabel="Bulan berikutnya"
                hitSlop={10}
                style={atNow && { opacity: 0.25 }}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.ink} />
              </Pressable>
            </View>

            <View style={styles.hero}>
              <Text style={font(500, 14, '#FFFFFF')}>{atNow ? 'Diambil pribadi bulan ini' : `Diambil pribadi ${monthLabel(month)}`}</Text>
              <Text style={[font(800, 28, '#FFFFFF'), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(s?.drawn ?? 0)}
              </Text>
              <View style={styles.heroLine} />
              <View style={styles.heroTop}>
                <Text style={font(500, 13.5, colors.heroMuted)}>Modal masuk</Text>
                <Text style={font(700, 13.5, '#FFFFFF')}>{formatRupiah(s?.capital ?? 0)}</Text>
              </View>
              <View style={styles.heroTop}>
                <Text style={font(500, 13.5, colors.heroMuted)}>Diambil sejak awal tahun</Text>
                <Text style={font(700, 13.5, '#FFFFFF')}>{formatRupiah(s?.drawnYear ?? 0)}</Text>
              </View>
            </View>

            {toast ? <Text style={[font(600, 13, colors.profit), styles.center]}>{toast}</Text> : null}

            {error ? (
              <Text style={[font(600, 14, colors.loss), styles.pad]}>Gagal dimuat: {error}</Text>
            ) : !s ? (
              <ActivityIndicator style={styles.loading} color={colors.ink} />
            ) : s.rows.length === 0 ? (
              <Text style={[type.caption, styles.center]}>Tidak ada modal masuk atau uang diambil pada {monthLabel(month)}.</Text>
            ) : (
              groups.map((g) => (
                <View key={g.day} style={styles.group}>
                  <Text style={[type.section, styles.sectionTitle]}>
                    {g.day === today ? `Hari ini, ${formatDay(g.day)}` : formatDay(g.day)}
                  </Text>
                  <Card>
                    {g.rows.map((r, i) => {
                      const { title, sub } = describe(r.j, r.walletId ?? '', r.amount);
                      const inn = r.amount > 0;
                      const c = inn ? colors.profit : colors.loss;
                      return (
                        <View key={r.j.id}>
                          {i ? <Divider /> : null}
                          <View style={styles.mut}>
                            <View style={[styles.mutIcon, { backgroundColor: inn ? '#E3F6EC' : '#FDECEA' }]}>
                              <Ionicons name={inn ? 'arrow-down' : 'arrow-up'} size={16} color={c} />
                            </View>
                            <View style={styles.flex}>
                              <Text style={font(600, 14)} numberOfLines={1}>{title}</Text>
                              <Text style={font(500, 12, colors.muted)} numberOfLines={2}>
                                {TIME.format(new Date(r.j.at))}
                                {sub ? ` · ${sub}` : ''}
                                {r.j.pending ? ' · belum terkirim' : ''}
                              </Text>
                            </View>
                            <View style={styles.right}>
                              <Text style={font(700, 14.5, c)}>{(inn ? '+' : '−') + formatNumber(Math.abs(r.amount))}</Text>
                              <Text style={font(500, 12, colors.muted)} numberOfLines={1}>{nameOf(r.walletId)}</Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </Card>
                </View>
              ))
            )}
            <Text style={[type.caption, styles.center]}>Prive tidak mengurangi untung, tapi mengurangi uang usaha.</Text>
          </ScrollView>
        )}
      </BottomEdge>
    </View>
  );
}

const styles = StyleSheet.create({
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: 4 },
  monthText: { minWidth: 150, textAlign: 'center' },
  heroLine: { height: 1, backgroundColor: 'rgba(255,255,255,0.14)', marginVertical: 8 },
  root: { flex: 1, backgroundColor: colors.background },
  loading: { marginTop: 24 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  flex: { flex: 1, gap: 2 },
  content: { paddingHorizontal: 16, gap: 8 },
  pad: { paddingHorizontal: 8, paddingVertical: 4 },
  center: { textAlign: 'center', marginTop: 8 },
  hero: { borderRadius: radius.card, backgroundColor: colors.ink, paddingVertical: 18, paddingHorizontal: 20, gap: 4 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  tight: { letterSpacing: -0.5 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 16, paddingTop: 12 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionPrimary: { backgroundColor: colors.mint },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  detailTitle: { flex: 1, textAlign: 'center' },
  openCard: { padding: 18, gap: 8 },
  group: { gap: 0 },
  mut: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  mutIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
});
