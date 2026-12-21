import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { InfoLabel } from '../components/InfoTip';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { CLOSE_HOUR, dayKey, dayRange, shiftDay } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { countText, summarize, type Sale } from '../lib/ledger';
import { balancesAt, buildRecap, expenseOn, recapTsv } from '../lib/recap';
import { formatDay, formatShortDay, useDailySummaries, windowStart } from '../lib/reports';
import { useDaySales } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { useJournalSince } from '../lib/walletStore';
import { KIND_LABEL, type Wallet, type WalletKind } from '../lib/wallets';
import { colors, font, radius, type } from '../theme';

type Props = {
  bizId: string;
  todaySales: Sale[] | null;
  wallets: Wallet[] | null;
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
 * hasil hari itu, posisi uang per dompet saat tutup, lalu "Salin rekap" → satu baris Google Sheet.
 */
export function ReportsScreen({ bizId, todaySales, wallets, sync, onOpenDay, onBack }: Props) {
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
  const recap = ready ? buildRecap(day, sum, expenseOn(journals, day), balancesAt(wallets, journals, to)) : null;

  // Tanda "disalin" milik hari yang disalin; pindah hari → tanda hilang sendiri.
  const [copiedAt, setCopiedAt] = useState<{ what: 'row' | 'header'; day: string } | null>(null);
  const copied = copiedAt?.day === day ? copiedAt.what : null;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (withHeader: boolean) => {
    if (!recap) return;
    await Clipboard.setStringAsync(recapTsv(recap, withHeader));
    setCopiedAt({ what: withHeader ? 'header' : 'row', day });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedAt(null), 2500);
  };

  return (
    <Screen title="Laporan" aside={<SyncBadge status={sync} quiet />} onBack={onBack}>
      <ScrollView contentContainerStyle={styles.content}>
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
            style={font(800, 30, !recap || !sum.count ? colors.heroMuted : recap.netProfit < 0 ? '#FF8A80' : colors.mint)}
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
          {!recap ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : (
            <>
              <Row label="Pendapatan" sub={countText(sum.count, (sales ?? []).filter((s) => s.voided).length)} value={formatNumber(recap.revenue)} />
              <Divider />
              <Row label="HPP (modal terjual)" value={minus(recap.cost)} />
              <Divider />
              <Row label="Untung kotor" value={formatNumber(recap.grossProfit)} bold />
              <Divider />
              <Row label="Pengeluaran" value={minus(recap.expense)} />
              <Divider />
              <Row
                label="Untung bersih"
                value={formatNumber(recap.netProfit)}
                bold
                color={recap.netProfit < 0 ? colors.loss : colors.profit}
              />
            </>
          )}
        </Card>
        {recap?.debt ? (
          <Text style={[type.caption, styles.note]}>Masih utang {isToday ? 'hari ini' : 'hari itu'}: {formatNumber(recap.debt)} (sudah termasuk pendapatan, belum jadi uang)</Text>
        ) : null}
        {sum.count ? (
          <Pressable onPress={() => onOpenDay(day)} hitSlop={6} accessibilityRole="button" style={styles.link}>
            <Text style={font(600, 13.5, colors.profit)}>Lihat transaksi {isToday ? 'hari ini' : 'hari itu'}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.profit} />
          </Pressable>
        ) : null}

        <View style={styles.sectionRow}>
          <InfoLabel
            label={isToday ? 'Posisi uang sekarang' : 'Posisi uang saat tutup'}
            style={type.section}
            info={`Saldo tiap dompet pada akhir hari usaha (${pad(CLOSE_HOUR - 1)}.59), dihitung dari catatan. Hitung laci, cocokkan, dan catat kulakan dulu sebelum menyalin rekap.`}
          />
        </View>
        <Card>
          {!recap ? (
            <ActivityIndicator style={styles.loading} color={colors.ink} />
          ) : recap.wallets.length === 0 ? (
            <Text style={[type.caption, styles.row]}>Belum ada dompet aktif.</Text>
          ) : (
            <>
              {recap.wallets.map((w, i) => {
                const head = i === 0 || recap.wallets[i - 1].kind !== w.kind;
                return (
                  <View key={w.id}>
                    {head ? <Text style={[font(600, 11.5, colors.muted), styles.group]}>{GROUP[w.kind]}</Text> : null}
                    <Row label={w.name} value={formatNumber(w.balance)} tight />
                  </View>
                );
              })}
              <Divider />
              <Row label="Total kas" value={formatNumber(recap.totalCash)} bold />
            </>
          )}
        </Card>

        <PillButton
          title={copied === 'row' ? 'Rekap disalin ✓' : 'Salin rekap untuk Google Sheet'}
          onPress={() => copy(false)}
          disabled={!recap}
          style={styles.copy}
        />
        <Pressable onPress={() => copy(true)} disabled={!recap} hitSlop={6} accessibilityRole="button" style={styles.copyHeader}>
          <Text style={font(600, 13, colors.muted)}>
            {copied === 'header' ? 'Disalin bersama judul kolom ✓' : 'Pertama kali? Salin bersama judul kolom'}
          </Text>
        </Pressable>

        <History days={days} error={error} today={today} selected={day} todaySales={todaySales} onPick={setDay} />
      </ScrollView>
    </Screen>
  );
}

const GROUP: Record<WalletKind, string> = {
  cash: 'LACI',
  server: 'SERVER',
  ewallet: KIND_LABEL.ewallet.toUpperCase(),
  bank: 'BANK',
};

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
  onPick,
}: {
  days: ReturnType<typeof useDailySummaries>['days'];
  error: string | null;
  today: string;
  selected: string;
  todaySales: Sale[] | null;
  onPick: (day: string) => void;
}) {
  const sum = summarize(todaySales ?? []);
  const todayVoided = (todaySales ?? []).filter((s) => s.voided).length;
  const past = (days ?? []).filter((d) => d.day !== today);
  const rows = [
    ...(sum.count || todayVoided ? [{ day: today, total: sum.revenue, count: sum.count, profit: sum.profit, voided: todayVoided }] : []),
    ...past,
  ];
  const from = windowStart(30);
  const oldest = rows.length ? rows[rows.length - 1].day : today;
  const span = (a: string) => (a === today ? formatShortDay(today) : `${formatShortDay(a)} – ${formatShortDay(today)}`);
  const title = !days || !rows.length ? 'Riwayat penjualan' : oldest > from ? `Sejak mulai mencatat · ${span(oldest)}` : `30 hari terakhir · ${span(from)}`;
  const sum30 = past.reduce((a, d) => a + d.total, sum.revenue);
  const profit30 = past.reduce((a, d) => a + d.profit, sum.profit);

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
              <Text style={font(600, 12, colors.profit)}>untung {formatNumber(profit30)}</Text>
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
                style={({ pressed }) => [styles.row, (pressed || d.day === selected) && styles.pressed]}
                onPress={() => onPick(d.day)}
                accessibilityRole="button"
                accessibilityHint="Tampilkan rekap hari itu"
              >
                <View style={styles.flex}>
                  <Text style={font(d.day === selected ? 700 : 500, 14)}>{d.day === today ? `Hari ini, ${formatDay(d.day)}` : formatDay(d.day)}</Text>
                  <Text style={type.tiny}>{countText(d.count, d.voided)}</Text>
                </View>
                <View style={styles.right}>
                  <Text style={font(600, 14, d.count ? colors.ink : colors.muted)}>{formatRupiah(d.total)}</Text>
                  <Text style={font(600, 12, !d.count ? colors.muted : d.profit < 0 ? colors.loss : colors.profit)}>untung {formatNumber(d.profit)}</Text>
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
  copyHeader: { alignSelf: 'center', paddingVertical: 6 },
});
