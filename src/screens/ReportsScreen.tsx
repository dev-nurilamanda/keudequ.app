import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { DayPicker } from '../components/DayPicker';
import { MonthPicker } from '../components/MonthPicker';
import { Divider } from '../components/Card';
import { BottomEdge } from '../components/BottomEdge';
import { DOTS, EyeButton, useEye } from '../components/EyeButton';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SegmentedControl } from '../components/SegmentedControl';
import { SyncBadge } from '../components/SyncBadge';
import { asBooked } from '../lib/closing';
import { openBons, receivableAt } from '../lib/bon';
import { closeDay, dayKey, dayRange } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { journalRows, journalTsv, withoutJournal } from '../lib/journalSheet';
import { summarize, type Sale } from '../lib/ledger';
import { balancesAt, buildRecap, drawerFlow, drawingsOn, totalAssets } from '../lib/recap';
import type { ShareRule } from '../lib/profitShare';
import { formatShortDay, formatTime } from '../lib/reports';
import { useDaySales, useDebtSales } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { lentAt } from '../lib/loans';
import { useJournalSince, useLoanJournals, useSettlements } from '../lib/walletStore';
import { CASH_WALLET, type Wallet, type WalletKind } from '../lib/wallets';
import { colors, font, pressedBg, pressedScale, type, heroGlow } from '../theme';
import { MonthReportView } from './MonthReportView';
import { ReportDetailSheet, type ReportDetail } from './ReportDetailSheet';

type Props = {
  bizId: string;
  uid: string;
  /** Tambah modal & Ambil pribadi hanya untuk pemilik. */
  isOwner: boolean;
  todaySales: Sale[] | null;
  wallets: Wallet[] | null;
  /** Aturan pembagian laba (Lainnya → Pembagian laba). */
  shareRule: ShareRule;
  sync: SyncStatus;
  /** "Lihat transaksi" → tab Penjualan pada hari itu. */
  onOpenDay: (day: string) => void;
  /** Ketuk satu dompet → mutasinya di tab Dompet. */
  onOpenWallet: (id: string) => void;
  /** Buka lembar Pelunasan. */
  onSettle: () => void;
  /** Laci belum dihitung → Rekonsiliasi (satu-satunya tempat menghitung, Nuril 27 Des). */
  onReconcile: () => void;
  onBack: () => void;
};

const KIND_TILE: Record<Exclude<WalletKind, 'cash'>, { label: string; icon: ComponentProps<typeof Ionicons>['name']; unit: string }> = {
  bank: { label: 'Bank', icon: 'card-outline', unit: 'rekening' },
  ewallet: { label: 'E-wallet', icon: 'wallet-outline', unit: 'dompet' },
  server: { label: 'Deposit server', icon: 'phone-portrait-outline', unit: 'aplikasi' },
  goods: { label: 'Barang', icon: 'cube-outline', unit: 'dompet' },
};

type Span = 'day' | 'month';
const SPANS: { value: Span; label: string }[] = [
  { value: 'day', label: 'Hari' },
  { value: 'month', label: 'Bulan' },
];

/**
 * Laporan satu layar (Nuril 25 Des, docs/design/laporan/draf.png): untung, total harta, lalu enam kotak
 * tempat uangnya berada (jumlahnya = total harta). Rinciannya di lembar bawah, supaya tidak perlu menggulir.
 * Laci dihitung di Lainnya → Rekonsiliasi; Salin jurnal tidak menunggu laci dihitung.
 */
export function ReportsScreen({ bizId, uid, isOwner, todaySales, wallets, shareRule, sync, onOpenDay, onOpenWallet, onSettle, onReconcile, onBack }: Props) {
  const today = dayKey();
  // null = hari ini, ikut berganti saat lewat tengah malam.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && picked < today ? picked : today;
  const isToday = day === today;
  const [span, setSpan] = useState<Span>('day');
  // null = bulan ini.
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const thisMonth = today.slice(0, 7);
  const month = pickedMonth && pickedMonth < thisMonth ? pickedMonth : thisMonth;
  const monthly = span === 'month';
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const other = useDaySales(bizId, isToday ? null : day);
  const sales = isToday ? todaySales : other.sales;
  const { from, to } = dayRange(day);
  const { journals, error: journalError } = useJournalSince(bizId, from);
  const debts = useDebtSales(bizId);
  const settlements = useSettlements(bizId);
  const loans = useLoanJournals(bizId);
  const bonError = debts.error ?? settlements.error ?? loans.error;
  const error = (isToday ? null : other.error) ?? journalError;

  const ready = sales !== null && journals !== null && wallets !== null;
  const booked = ready ? asBooked(day.slice(0, 7), sales, journals) : [];
  const recap = ready ? buildRecap(day, booked, journals, balancesAt(wallets, journals, to)) : null;
  const bons = debts.sales && settlements.journals ? openBons(debts.sales, settlements.journals) : null;
  // Bon + uang yang dipinjamkan: enam kotak tetap berjumlah total harta.
  const lent = loans.journals ? lentAt(loans.journals, to) : null;
  const owed = bons && journals && lent !== null ? receivableAt(bons, journals, to) + lent : null;
  // Siapa yang berutang pada akhir hari itu, bukan sekarang.
  const bonsThen =
    debts.sales && settlements.journals
      ? openBons(debts.sales.filter((s) => s.clientCreatedAt < to), settlements.journals.filter((j) => j.at < to))
      : [];
  const people = new Set(bonsThen.map((b) => (b.sale.debtor ?? '').trim().toLowerCase())).size;

  const opened = wallets?.find((w) => w.id === CASH_WALLET)?.opened === true;
  // Hitung tanpa mengintip (Nuril 22 Des): angka catatan laci hari ini baru tampil sesudah dihitung.
  const hideDrawer = isToday && opened && !!recap && !recap.counted;
  // Total harta tidak menunggu laci dihitung (Nuril 2 Jan), kecuali untuk kasir.
  const assets = recap && owed !== null && (!hideDrawer || isOwner) ? totalAssets(recap.wallets, owed) : null;

  const rows = ready ? journalRows(day, journals, wallets, sales) : [];
  const missing = withoutJournal(sales ?? []);

  // Saldo tertutup: ketukan pertama membuka mata, berikutnya rinciannya.
  const eye = useEye();
  const mask = (v: string) => (eye.see ? v : DOTS);
  const showing = (d: ReportDetail) => () => (eye.see ? setDetail(d) : eye.open());
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const count = () => (isOwner ? onReconcile() : Alert.alert('Laci belum dihitung', 'Hanya pemilik yang bisa menghitung laci.'));

  // Tanda "disalin" milik hari yang disalin; pindah hari → tanda hilang sendiri.
  const [copiedDay, setCopiedDay] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    await Clipboard.setStringAsync(journalTsv(day, rows));
    setCopiedDay(day);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedDay(null), 2500);
  };

  const wait = error ? '—' : '…';
  const num = (n: number | undefined) => (n === undefined ? wait : formatNumber(n));
  const held = (n: number | undefined) => (n === undefined ? wait : mask(formatNumber(n)));
  const bonWait = bonError ? '—' : wait;
  const kindTile = (kind: Exclude<WalletKind, 'cash'>) => {
    const { label, icon, unit } = KIND_TILE[kind];
    const list = recap?.wallets.filter((w) => w.kind === kind);
    return (
      <Tile
        icon={icon}
        label={label}
        value={held(list?.reduce((a, w) => a + w.balance, 0))}
        sub={!list ? '' : !list.length ? 'Belum ada' : kind === 'goods' && list.length === 1 ? 'Harga modal' : `${list.length} ${unit}`}
        onPress={() => recap && showing(kind)()}
      />
    );
  };

  const net = recap?.netProfit;
  return (
    <Screen
      title="Laporan"
      onBack={onBack}
      nav={
        <>
          <SyncBadge status={sync} compact quiet />
          {monthly ? (
            <MonthPicker month={month} last={thisMonth} onChange={setPickedMonth} />
          ) : (
            <DayPicker day={day} today={today} onChange={(d) => setPicked(d >= today ? null : d)} />
          )}
        </>
      }
    >
      <BottomEdge
        footer={
          monthly ? null : (
            <View style={styles.buttons}>
              <PillButton
                title={copiedDay === day ? 'Jurnal disalin ✓' : ready && !rows.length ? 'Belum ada jurnal' : `Salin jurnal ${formatShortDay(day)}`}
                onPress={copy}
                disabled={!rows.length}
                style={styles.copy}
              />
            </View>
          )
        }
      >
        {(space) => (
          <ScrollView ref={page} contentContainerStyle={[styles.content, { paddingBottom: space + 14 }]} showsVerticalScrollIndicator={false}>
            <SegmentedControl options={SPANS} value={span} onChange={setSpan} />
            {monthly ? (
              <MonthReportView
                bizId={bizId}
                month={month}
                uid={uid}
                isOwner={isOwner}
                ended={month < closeDay().slice(0, 7)}
                bons={bons}
                wallets={wallets}
                rule={shareRule}
                onOpenDay={(d) => {
                  setPicked(d >= today ? null : d);
                  setSpan('day');
                  page.current?.scrollTo({ y: 0, animated: false });
                }}
              />
            ) : (
              <>
                {error ? <Text style={[font(600, 13, colors.loss), styles.note]}>Data gagal dimuat: {error}</Text> : null}
                {bonError ? <Text style={[font(600, 13, colors.loss), styles.note]}>Bon gagal dimuat: {bonError}</Text> : null}

                <Pressable
                  onPress={() => recap && setDetail('profit')}
                  accessibilityRole="button"
                  accessibilityHint="Lihat rincian untung"
                  style={({ pressed }) => [styles.hero, { backgroundColor: pressed ? pressedBg(colors.ink) : colors.ink }]}
                >
                  <View style={styles.line}>
                    <View style={[styles.flex, styles.heroTop]}>
                      <Text style={font(500, 14, '#FFFFFF')}>{isToday ? 'Untung bersih hari ini' : 'Untung bersih'}</Text>
                      <Text
                        style={[font(800, 27, !net ? colors.heroMuted : net < 0 ? '#FF8A80' : colors.mint), styles.big]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {net === undefined ? wait : formatRupiah(net)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.heroMuted} />
                  </View>
                  <View style={styles.stats}>
                    <Stat label="Pendapatan" value={num(recap?.revenue)} />
                    <Stat label="HPP" value={num(recap?.cost)} />
                    <Stat label="Pengeluaran" value={num(recap?.expense)} />
                  </View>
                </Pressable>

                <View style={styles.assets}>
                  <Pressable
                    onPress={() => (assets !== null ? showing('assets')() : hideDrawer && count())}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.assetRow, styles.line, pressed && { backgroundColor: colors.pressed }]}
                  >
                    <View style={[styles.flex, styles.assetText]}>
                      <Text style={font(500, 14)}>{isToday ? 'Total harta' : 'Total harta akhir hari'}</Text>
                      {hideDrawer && assets !== null ? <Text style={type.tiny} numberOfLines={1}>Laci belum dihitung</Text> : null}
                    </View>
                    <Text style={[hideDrawer && assets === null ? font(600, 13.5, colors.muted) : font(800, 20), styles.big]} numberOfLines={1} adjustsFontSizeToFit>
                      {assets !== null ? mask(formatRupiah(assets)) : hideDrawer && !isOwner ? 'Laci belum dihitung' : bonWait}
                    </Text>
                    <EyeButton eye={eye} />
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                  {isOwner && recap?.drawn ? (
                    <>
                      <Divider />
                      <Pressable
                        onPress={() => setDetail('drawn')}
                        accessibilityRole="button"
                        accessibilityHint="Lihat rincian yang diambil"
                        style={({ pressed }) => [styles.assetRow, styles.line, pressed && { backgroundColor: colors.pressed }]}
                      >
                        <Text style={[font(500, 14), styles.flex]}>Ambil pribadi</Text>
                        <Text style={font(700, 16)}>−{formatNumber(recap.drawn)}</Text>
                        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                      </Pressable>
                    </>
                  ) : null}
                </View>

                <View style={styles.pair}>
                  <Tile
                    icon="rupiah"
                    label="Laci tunai"
                    value={hideDrawer ? 'Belum dihitung' : held(recap?.drawerBalance)}
                    soft={hideDrawer}
                    sub={
                      !recap
                        ? ''
                        : hideDrawer
                          ? isOwner ? 'Ketuk: Rekonsiliasi' : 'Menunggu pemilik'
                          : recap.countedAt === null
                            ? 'Menurut catatan'
                            : recap.drawerDiff
                              ? `${formatTime(recap.countedAt)}, ${recap.drawerDiff < 0 ? 'kurang' : 'lebih'} ${formatNumber(Math.abs(recap.drawerDiff))}`
                              : `Dihitung ${formatTime(recap.countedAt)}, pas`
                    }
                    onPress={() => (hideDrawer ? count() : recap && showing('cash')())}
                  />
                  <Tile
                    icon="people-outline"
                    label={lent ? 'Piutang' : 'Bon'}
                    value={owed === null ? bonWait : mask(formatNumber(owed))}
                    sub={owed === null ? '' : lent ? (eye.see ? `Bon ${formatNumber(owed - lent)}, pinjaman ${formatNumber(lent)}` : 'Bon dan pinjaman') : people ? `${people} orang` : 'Tidak ada'}
                    onPress={() => owed !== null && showing('debt')()}
                  />
                </View>
                <View style={styles.pair}>
                  {kindTile('bank')}
                  {kindTile('ewallet')}
                </View>
                <View style={styles.pair}>
                  {kindTile('server')}
                  {kindTile('goods')}
                </View>

                {missing ? (
                  <Text style={[font(600, 13, colors.loss), styles.note]}>{missing} transaksi tidak ikut tersalin karena dompet pembayarannya belum ada saat dicatat.</Text>
                ) : null}
              </>
            )}
          </ScrollView>
        )}
      </BottomEdge>

      {recap ? (
        <ReportDetailSheet
          detail={detail}
          day={day}
          isToday={isToday}
          isOwner={isOwner}
          recap={recap}
          drawings={drawingsOn(journals ?? [], day)}
          flow={drawerFlow(journals ?? [], day, recap.drawerBalance)}
          sales={summarize(booked)}
          bons={bonsThen}
          owed={(owed ?? 0) - (lent ?? 0)}
          lent={lent ?? 0}
          onClose={() => setDetail(null)}
          onOpenDay={onOpenDay}
          onOpenWallet={onOpenWallet}
          onSettle={onSettle}
        />
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.flex}>
      <Text style={font(500, 12, colors.heroMuted)}>{label}</Text>
      <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function Tile({ icon, label, value, sub, soft, onPress }: { icon: IconName; label: string; value: string; sub: string; soft?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}, ${sub}`}
      style={({ pressed }) => [styles.tile, pressed && [{ backgroundColor: colors.pressed }, pressedScale]]}
    >
      <View style={styles.tileHead}>
        <Icon name={icon} size={15} color={colors.muted} />
        <Text style={[font(500, 13, colors.muted), styles.flex]} numberOfLines={1}>{label}</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.muted} />
      </View>
      <Text style={soft ? font(700, 15, colors.muted) : font(800, 18)} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={type.tiny} numberOfLines={1}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, gap: 10 },
  hero: { ...heroGlow, borderRadius: 24, padding: 16, gap: 12 },
  heroTop: { alignItems: 'flex-start', gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  big: { letterSpacing: -0.5, flexShrink: 1 },
  stats: { flexDirection: 'row', gap: 8 },
  assets: { borderRadius: 24, backgroundColor: colors.card, overflow: 'hidden' },
  assetText: { paddingVertical: 8 },
  assetRow: { paddingHorizontal: 16, minHeight: 52 },
  // Mengisi sisa layar; di layar pendek berhenti di 92 dan halamannya bisa digulir.
  pair: { flexGrow: 1, minHeight: 92, maxHeight: 124, flexDirection: 'row', gap: 10 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center', gap: 2 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { paddingHorizontal: 16 },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  copy: { flex: 1, paddingHorizontal: 12 },
});
