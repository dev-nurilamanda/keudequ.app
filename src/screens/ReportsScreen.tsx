import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { InfoLabel } from '../components/InfoTip';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { CLOSE_HOUR, dayKey, dayRange, shiftDay } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { openBons, type Bon } from '../lib/bon';
import { countText, saleTitle, summarize, type Sale } from '../lib/ledger';
import { journalRows, journalTsv, withoutJournal } from '../lib/journalSheet';
import { balancesAt, buildRecap, netHistory } from '../lib/recap';
import { formatDay, formatShortDay, useDailySummaries, windowStart } from '../lib/reports';
import { useDaySales, useDebtSales } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { useJournalSince, useSettlements } from '../lib/walletStore';
import { CASH_WALLET, type Journal, type Wallet } from '../lib/wallets';
import { colors, font, radius, type } from '../theme';
import { CountSheet, SettleSheet } from './ReportSheets';

type Props = {
  bizId: string;
  uid: string;
  todaySales: Sale[] | null;
  wallets: Wallet[] | null;
  /** Jurnal pengeluaran, pindah saldo & hitung laci: untung bersih tiap hari di riwayat. */
  costs: { journals: Journal[] | null; error: string | null };
  sync: SyncStatus;
  /** "Lihat transaksi" → tab Penjualan pada hari itu. */
  onOpenDay: (day: string) => void;
  /** Dibuka dari Lainnya → ada tombol kembali. */
  onBack?: () => void;
};

const pad = (n: number) => String(n).padStart(2, '0');
const hh = (h: number) => `${pad(h)}.00`;

/**
 * Laporan = rekap tutup kios (Nuril 21 Des, draf rekap.png): satu hari usaha (04.00–03.59),
 * hasil hari itu, bon, hitung fisik laci, posisi uang saat tutup, lalu "Salin jurnal" → Google Sheet.
 */
export function ReportsScreen({ bizId, uid, todaySales, wallets, costs, sync, onOpenDay, onBack }: Props) {
  const today = dayKey();
  const [day, setDay] = useState(today);
  const isToday = day === today;
  const other = useDaySales(bizId, isToday ? null : day);
  const sales = isToday ? todaySales : other.sales;
  const salesError = isToday ? null : other.error;
  const { from, to } = dayRange(day);
  const { journals, error: journalError } = useJournalSince(bizId, from);
  const { days, error } = useDailySummaries(bizId, 30);

  const sum = summarize(sales ?? []);
  const ready = sales !== null && journals !== null && wallets !== null;
  const recap = ready ? buildRecap(day, sales, journals, balancesAt(wallets, journals, to)) : null;
  // Selama memuat: susunan barisnya sama, angkanya "…". Kartu yang menyusut jadi putaran membuat halaman
  // memendek lalu memanjang, dan posisi gulir terlempar ke tengah (video 42504).
  const view = recap ?? (wallets ? buildRecap(day, [], [], balancesAt(wallets, [], to)) : null);
  const show = (text: string) => (recap ? text : '…');
  const opened = wallets?.find((w) => w.id === CASH_WALLET)?.opened === true;
  // Hari lama tidak bisa dihitung lagi bila laci sudah dihitung sesudahnya: saldo yang sudah cocok akan rusak.
  const countedLater = (journals ?? []).some((j) => j.at >= to && j.meta?.act === 'count');
  const canCount = opened && !countedLater;

  // Hitung tanpa mengintip (Nuril 22 Des): angka catatan laci baru tampil sesudah hitungan fisik disimpan.
  const hideDrawer = !!recap && !recap.counted && canCount;

  // Hari yang tidak bisa dihitung lagi tetap boleh disalin: satu hari terlewat membuat saldo di Sheet tidak cocok.
  const rows = ready ? journalRows(day, journals, wallets, sales) : [];
  const canCopy = !!recap && !hideDrawer && rows.length > 0;
  const missing = withoutJournal(sales ?? []);

  const debts = useDebtSales(bizId);
  const settlements = useSettlements(bizId);
  const bonError = debts.error ?? settlements.error;
  const bons = debts.sales && settlements.journals ? openBons(debts.sales, settlements.journals) : null;
  const [counting, setCounting] = useState(false);
  const [paying, setPaying] = useState<Bon | null>(null);

  // Tanda "disalin" milik hari yang disalin; pindah hari → tanda hilang sendiri.
  // Hari dipilih dari riwayat di bawah → naik ke atas, supaya tanggal dan untungnya langsung kelihatan.
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const pick = (d: string) => {
    setDay(d);
    scroller.current?.scrollTo({ y: 0, animated: true });
  };

  const [copiedDay, setCopiedDay] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    if (!canCopy) return;
    await Clipboard.setStringAsync(journalTsv(day, rows));
    setCopiedDay(day);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedDay(null), 2500);
  };

  return (
    <Screen title="Laporan" aside={<SyncBadge status={sync} quiet />} onBack={onBack}>
      <ScrollView ref={scroller} contentContainerStyle={styles.content}>
        <View style={styles.dayNav}>
          <Pressable onPress={() => setDay(shiftDay(day, -1))} hitSlop={10} accessibilityLabel="Hari sebelumnya" style={styles.navBtn}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={[font(700, 15), styles.center]}>{isToday ? `Hari ini, ${formatDay(day)}` : formatDay(day)}</Text>
            <Text style={[type.tiny, styles.center]}>
              Hari usaha {formatShortDay(day)} {hh(CLOSE_HOUR)} – {formatShortDay(shiftDay(day, 1))} {pad(CLOSE_HOUR - 1)}.59
            </Text>
          </View>
          <Pressable
            onPress={() => setDay(shiftDay(day, 1))}
            disabled={isToday}
            hitSlop={10}
            accessibilityLabel="Hari berikutnya"
            style={[styles.navBtn, isToday && styles.off]}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text style={font(500, 13.5, colors.heroMuted)}>{isToday ? 'Untung bersih hari ini' : 'Untung bersih'}</Text>
          <Text
            style={font(800, 30, !recap || (!sum.count && !recap.netProfit) ? colors.heroMuted : recap.netProfit < 0 ? '#FF8A80' : colors.mint)}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {recap ? formatRupiah(recap.netProfit) : '—'}
          </Text>
          <View style={styles.heroRow}>
            <Hero label="Pendapatan" value={recap?.revenue} />
            <Hero label="HPP" value={recap?.cost} />
            <Hero label="Pengeluaran" value={recap?.expense} />
          </View>
        </View>

        {salesError || journalError ? (
          <Text style={[font(600, 13, colors.loss), styles.note]}>Data gagal dimuat: {salesError ?? journalError}</Text>
        ) : null}

        <Text style={[type.section, styles.sectionTitle]}>Hasil {isToday ? 'hari ini' : 'hari itu'}</Text>
        <Card>
          {!view ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : (
            <>
              <Row label="Penjualan produk" value={show(formatNumber(view.productRevenue))} />
              <Divider />
              <Row label="Pendapatan jasa" sub="Admin transfer + tarik tunai" value={show(formatNumber(view.serviceRevenue))} />
              <Divider />
              <Row label="Total pendapatan" sub={show(countText(sum.count, (sales ?? []).filter((s) => s.voided).length))} value={show(formatNumber(view.revenue))} bold />
              <Divider />
              <Row label="HPP (modal terjual)" value={show(minus(view.cost))} />
              <Divider />
              <Row
                label="Pengeluaran"
                sub={view.bankFee ? `Termasuk biaya bank transfer ${formatNumber(view.bankFee)}` : undefined}
                value={show(minus(view.expense))}
              />
              <Divider />
              <Row label="Selisih laci" sub={!recap || recap.counted ? undefined : 'Laci belum dihitung'} value={show(signed(view.drawerDiff))} />
              <Divider />
              <Row
                label="Untung bersih"
                value={show(formatNumber(view.netProfit))}
                bold
                color={!recap ? colors.muted : recap.netProfit < 0 ? colors.loss : colors.profit}
              />
            </>
          )}
        </Card>
        {sum.count || !recap ? (
          <Pressable onPress={() => onOpenDay(day)} hitSlop={6} accessibilityRole="button" style={styles.link}>
            <Text style={font(600, 13.5, colors.profit)}>Lihat transaksi {isToday ? 'hari ini' : 'hari itu'}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.profit} />
          </Pressable>
        ) : null}

        <Text style={[type.section, styles.sectionTitle]}>Bon pelanggan (piutang)</Text>
        <Card>
          {bonError ? (
            <Text style={[font(600, 13, colors.loss), styles.row]}>Bon gagal dimuat: {bonError}</Text>
          ) : !bons ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : (
            <>
              <Row
                label="Belum dibayar"
                sub={recap?.saleDebt ? `Bon baru ${isToday ? 'hari ini' : 'hari itu'} ${formatNumber(recap.saleDebt)}` : undefined}
                value={formatNumber(bons.reduce((a, b) => a + b.remaining, 0))}
                bold
              />
              {bons.map((b) => (
                <View key={b.sale.id}>
                  <Divider />
                  <Pressable
                    onPress={() => setPaying(b)}
                    accessibilityRole="button"
                    accessibilityHint="Catat pelunasan bon ini"
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  >
                    <View style={styles.flex}>
                      <Text style={font(600, 14.5)} numberOfLines={1}>{b.sale.debtor || 'Tanpa nama'}</Text>
                      <Text style={type.tiny} numberOfLines={1}>{formatShortDay(b.sale.day)} · {saleTitle(b.sale.items)}</Text>
                    </View>
                    <Text style={font(600, 14.5)}>{formatNumber(b.remaining)}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
            </>
          )}
        </Card>

        <View style={styles.sectionRow}>
          <InfoLabel
            label="Uang di laci"
            style={type.section}
            info="Hitung uang di laci saat tutup, lalu isi di sini. Selisihnya ikut mengubah untung bersih, dan saldo laci disamakan dengan hitunganmu supaya besok mulai dari angka yang benar."
          />
        </View>
        <Card>
          {!view ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : (
            <>
              <Row label="Laci menurut catatan" value={hideDrawer ? 'Tampil setelah dihitung' : show(formatNumber(view.drawerBook))} />
              <Divider />
              <Row
                label="Laci hitung fisik"
                sub={view.drawerAfter ? `Sesudah dihitung: ${signed(view.drawerAfter)}` : undefined}
                value={show(view.counted ? formatNumber(view.drawerCount) : 'Belum dihitung')}
              />
              <Divider />
              <Row
                label="Selisih"
                value={show(view.counted ? signed(view.drawerDiff) : '—')}
                bold
                color={view.drawerDiff < 0 ? colors.loss : undefined}
              />
            </>
          )}
        </Card>
        {recap && !canCount ? (
          <Text style={[type.caption, styles.note]}>
            {opened
              ? 'Laci sudah dihitung pada hari sesudahnya, jadi hari ini tidak bisa dihitung lagi.'
              : 'Isi saldo awal Laci tunai dulu di tab Dompet.'}
          </Text>
        ) : (
          <PillButton
            title={recap?.counted ? 'Hitung ulang laci' : 'Isi hitungan laci'}
            variant="secondary"
            onPress={() => setCounting(true)}
            disabled={!recap}
          />
        )}

        <View style={styles.sectionRow}>
          <InfoLabel
            label={isToday ? 'Posisi uang sekarang' : 'Posisi uang saat tutup'}
            style={type.section}
            info={`Saldo tiap dompet pada akhir hari usaha (${pad(CLOSE_HOUR - 1)}.59), dihitung dari catatan. Deposit server tidak ikut Total uang karena hanya bisa dipakai untuk jualan pulsa.`}
          />
        </View>
        <Card>
          {!view ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : (
            <>
              {view.wallets.filter((w) => w.kind !== 'server').map((w) => (
                <Row key={w.id} label={w.name} value={hideDrawer && w.id === CASH_WALLET ? 'Belum dihitung' : show(formatNumber(w.balance))} tight />
              ))}
              <Divider />
              <Row
                label="Total uang (laci + bank)"
                sub={view.wallets.some((w) => w.kind === 'ewallet') ? 'Termasuk e-wallet' : undefined}
                value={hideDrawer ? '—' : show(formatNumber(view.totalMoney))}
                bold
              />
              {view.wallets.some((w) => w.kind === 'server') ? (
                <>
                  <Divider />
                  <Text style={[font(600, 11.5, colors.muted), styles.group]}>DEPOSIT SERVER</Text>
                  {view.wallets.filter((w) => w.kind === 'server').map((w) => (
                    <Row key={w.id} label={w.name} value={show(formatNumber(w.balance))} tight />
                  ))}
                </>
              ) : null}
            </>
          )}
        </Card>

        <PillButton
          title={copiedDay === day ? 'Jurnal disalin ✓' : 'Salin jurnal untuk Google Sheet'}
          onPress={copy}
          disabled={!canCopy}
          style={styles.copy}
        />
        {recap && !canCopy ? (
          <Text style={[type.caption, styles.center]}>{hideDrawer ? 'Isi hitungan laci dulu supaya jurnalnya lengkap.' : 'Belum ada catatan untuk disalin.'}</Text>
        ) : null}
        {missing ? (
          <Text style={[font(600, 13, colors.loss), styles.note]}>{missing} transaksi tidak ikut tersalin karena dompet pembayarannya belum ada saat dicatat.</Text>
        ) : null}

        <History days={days} error={error} today={today} selected={day} todaySales={todaySales} costs={costs} onPick={pick} />
      </ScrollView>
      {recap ? (
        <CountSheet
          visible={counting}
          bizId={bizId}
          uid={uid}
          book={recap.drawerBalance - recap.drawerDiff}
          current={recap.drawerBalance}
          at={isToday ? undefined : to - 1}
          onClose={() => setCounting(false)}
        />
      ) : null}
      <SettleSheet bon={paying} bizId={bizId} uid={uid} wallets={wallets ?? []} onClose={() => setPaying(null)} />
    </Screen>
  );
}

const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : formatNumber(n));
const minus = (n: number) => (n ? `−${formatNumber(n)}` : '0');

function Row({ label, sub, value, bold, color, tight }: { label: string; sub?: string; value: string; bold?: boolean; color?: string; tight?: boolean }) {
  return (
    <View style={[styles.row, tight && styles.tight]}>
      <View style={styles.flex}>
        <Text style={font(bold ? 700 : 500, 14.5)} numberOfLines={1}>{label}</Text>
        {sub ? <Text style={type.tiny}>{sub}</Text> : null}
      </View>
      <Text style={font(bold ? 800 : 600, bold ? 15 : 14.5, color ?? colors.ink)}>{value}</Text>
    </View>
  );
}

function Hero({ label, value }: { label: string; value: number | undefined }) {
  return (
    <View style={styles.flex}>
      <Text style={font(500, 12, colors.heroMuted)}>{label}</Text>
      <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>
        {value === undefined ? '—' : formatNumber(value)}
      </Text>
    </View>
  );
}

/** 30 hari terakhir; ketuk satu hari → rekap hari itu di atas. */
function History({
  days,
  error,
  today,
  selected,
  todaySales,
  costs,
  onPick,
}: {
  days: ReturnType<typeof useDailySummaries>['days'];
  error: string | null;
  today: string;
  selected: string;
  todaySales: Sale[] | null;
  costs: Props['costs'];
  onPick: (day: string) => void;
}) {
  const sum = summarize(todaySales ?? []);
  const todayVoided = (todaySales ?? []).filter((s) => s.voided).length;
  const from = windowStart(30);
  const gross = [
    ...(sum.count || todayVoided ? [{ day: today, total: sum.revenue, count: sum.count, profit: sum.profit, voided: todayVoided }] : []),
    ...(days ?? []).filter((d) => d.day !== today).map(({ day, total, count, profit, voided }) => ({ day, total, count, profit, voided })),
  ];
  const rows = netHistory(gross, costs.journals ?? [], from);
  // Pengeluaran belum terbaca → untung bersih belum boleh ditulis sebagai angka.
  const net = (n: number) => `untung bersih ${costs.journals ? formatNumber(n) : costs.error ? '—' : '…'}`;
  const oldest = rows.length ? rows[rows.length - 1].day : today;
  const span = (a: string) => (a === today ? formatShortDay(today) : `${formatShortDay(a)} – ${formatShortDay(today)}`);
  const title = !days || !rows.length ? 'Riwayat penjualan' : oldest > from ? `Sejak mulai mencatat · ${span(oldest)}` : `30 hari terakhir · ${span(from)}`;
  const sum30 = rows.reduce((a, d) => a + d.total, 0);
  const profit30 = rows.reduce((a, d) => a + d.profit, 0);
  const tone = (n: number) => (!costs.journals ? colors.muted : n < 0 ? colors.loss : colors.profit);

  return (
    <>
      <Text style={[type.section, styles.sectionTitle]}>{title}</Text>
      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <InfoLabel label="Total" style={font(600, 14)} info="Transaksi yang dibatalkan tidak dihitung." />
          </View>
          {error || !days ? (
            <Text style={font(700, 14, colors.muted)}>—</Text>
          ) : (
            <View style={styles.right}>
              <Text style={font(600, 14)}>{formatRupiah(sum30)}</Text>
              <Text style={font(600, 12, tone(profit30))}>{net(profit30)}</Text>
            </View>
          )}
        </View>
        {error ? (
          <>
            <Divider />
            <Text style={[font(600, 13, colors.loss), styles.row]}>Riwayat gagal dimuat: {error}</Text>
          </>
        ) : !days ? (
          <ActivityIndicator style={styles.loading} color={colors.ink} />
        ) : rows.length === 0 ? (
          <>
            <Divider />
            <Text style={[type.caption, styles.row]}>Belum ada penjualan.</Text>
          </>
        ) : (
          rows.map((d) => (
            <View key={d.day}>
              <Divider />
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                onPress={() => onPick(d.day)}
                accessibilityRole="button"
                accessibilityState={{ selected: d.day === selected }}
                accessibilityHint="Tampilkan rekap hari itu"
              >
                {d.day === selected ? <Ionicons name="checkmark" size={18} color={colors.profit} /> : null}
                <View style={styles.flex}>
                  <Text style={font(d.day === selected ? 700 : 500, 14, d.day === selected ? colors.profit : colors.ink)}>{d.day === today ? `Hari ini, ${formatDay(d.day)}` : formatDay(d.day)}</Text>
                  <Text style={type.tiny}>{countText(d.count, d.voided)}</Text>
                </View>
                <View style={styles.right}>
                  <Text style={font(600, 14, d.count ? colors.ink : colors.muted)}>{formatRupiah(d.total)}</Text>
                  <Text style={font(600, 12, tone(d.profit))}>{net(d.profit)}</Text>
                </View>
              </Pressable>
            </View>
          ))
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 8 },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.card, padding: 8 },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  center: { textAlign: 'center' },
  hero: { borderRadius: radius.card, backgroundColor: colors.ink, padding: 20, gap: 6 },
  heroRow: { flexDirection: 'row', gap: 12, marginTop: 6 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12 },
  sectionRow: { paddingHorizontal: 16, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  tight: { paddingVertical: 8 },
  group: { paddingHorizontal: 16, paddingTop: 12, letterSpacing: 0.4 },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.pressed },
  loading: { padding: 16 },
  note: { paddingHorizontal: 16 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 4 },
  copy: { marginTop: 12 },
});
