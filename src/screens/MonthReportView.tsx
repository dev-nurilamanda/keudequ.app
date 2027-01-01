import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Card, Divider } from '../components/Card';
import { ProfitChart } from '../components/ProfitChart';
import { monthRange } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { countText } from '../lib/ledger';
import { drawnState, monthReport, shares, type Part } from '../lib/monthReport';
import { formatDay } from '../lib/reports';
import { useMonthSales } from '../lib/sales';
import type { Bon } from '../lib/bon';
import { borrowed, percentsFor, sharedDrawn, unpaidIn, type ShareRule } from '../lib/profitShare';
import { useBorrowed, useJournalSince, useShareJournals } from '../lib/walletStore';
import type { Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';
import { ProfitShareCard } from './ProfitShare';

const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long' });

type Props = {
  bizId: string;
  uid: string;
  month: string;
  /** Ambil pribadi hanya untuk pemilik. */
  isOwner: boolean;
  /** Bulannya sudah lewat. */
  ended: boolean;
  /** Bon yang masih terbuka sekarang; null = belum dimuat. */
  bons: Bon[] | null;
  wallets: Wallet[] | null;
  rule: ShareRule;
  onOpenDay: (day: string) => void;
};

/** Laporan > Bulan (Nuril 26 Des, docs/design/laporan-bulan/draf.png). Dipasang hanya saat dipilih, jadi data sebulan tidak dimuat percuma. */
export function MonthReportView({ bizId, uid, month, isOwner, ended, bons, wallets, rule, onOpenDay }: Props) {
  const { from, to } = monthRange(month);
  const { sales, error: salesError } = useMonthSales(bizId, month);
  const { journals, error: journalError } = useJournalSince(bizId, from, to);
  const shared = useShareJournals(bizId, month, isOwner);
  const carried = useBorrowed(bizId, month, isOwner);
  const r = useMemo(() => (sales && journals ? monthReport(month, sales, journals) : null), [month, sales, journals]);
  const error = salesError ?? journalError ?? carried.error;
  if (error) return <Text style={[font(600, 13, colors.loss), styles.note]}>Data gagal dimuat: {error}</Text>;
  if (!r) return <ActivityIndicator style={styles.wait} color={colors.ink} />;

  const [y, m] = month.split('-').map(Number);
  const net = r.netProfit;
  const label = MONTH.format(new Date(y, m - 1, 1));
  // Ambil pribadi dari pembagian laba dihitung untuk bulan yang dibagi, walau uangnya diambil bulan berikutnya.
  const drawn = r.drawn + (shared.journals ?? []).reduce((s, j) => s + sharedDrawn(j), 0);
  const early = borrowed(month, carried.journals ?? []);
  return (
    <>
      <View style={styles.hero}>
        <Text style={font(500, 14, '#FFFFFF')}>Untung bersih {label}</Text>
        <Text style={[font(800, 27, !net ? colors.heroMuted : net < 0 ? '#FF8A80' : colors.mint), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
          {formatRupiah(net)}
        </Text>
        <View style={styles.stats}>
          <Stat label="Pendapatan" value={r.revenue} />
          <Stat label="HPP" value={r.cost} />
          <Stat label="Pengeluaran" value={r.expense} />
        </View>
        {r.income ? <Text style={[font(500, 12.5, colors.heroMuted), styles.diff]}>Termasuk pendapatan lain {r.income > 0 ? '+' : '−'}{formatNumber(Math.abs(r.income))}</Text> : null}
        {r.lateNet ? (
          <Text style={[font(500, 12.5, colors.heroMuted), styles.diff]}>
            Termasuk batal penjualan hari lain {r.lateNet > 0 ? '+' : '−'}{formatNumber(Math.abs(r.lateNet))}
          </Text>
        ) : null}
        {r.drawerDiff ? (
          <Text style={[font(500, 12.5, colors.heroMuted), styles.diff]}>
            Termasuk selisih laci {r.drawerDiff > 0 ? '+' : '−'}{formatNumber(Math.abs(r.drawerDiff))}
          </Text>
        ) : null}
      </View>

      {isOwner ? (
        <ProfitShareCard
          key={month}
          bizId={bizId}
          uid={uid}
          month={month}
          label={label}
          ended={ended}
          net={net}
          drawn={r.drawn - r.drawnNext + early}
          early={early}
          unpaid={bons && carried.journals && unpaidIn(month, bons)}
          rule={{ ...rule, ...percentsFor(rule, month) }}
          wallets={wallets}
          shared={shared}
        />
      ) : null}
      <Parts title="Untung per sumber" total={r.revenue - r.cost} parts={r.sources} empty="Belum ada penjualan" />
      {r.incomes.length ? <Parts title="Pendapatan lain" total={r.income} parts={r.incomes} empty="" /> : null}
      <Parts title="Pengeluaran per jenis" total={r.expense} parts={r.expenses} empty="Tidak ada pengeluaran" />
      {isOwner ? <Drawn drawn={drawn} net={net} other={r.drawnShare} next={r.drawnNext} /> : null}

      <Card>
        <Text style={[font(800, 15.5), styles.daysTitle]}>Untung per hari</Text>
        <ProfitChart key={month} days={r.days} />
        {r.days.length ? (
          r.days.map((d, i) => (
            <View key={d.day}>
              {i ? <Divider /> : null}
              <Pressable
                onPress={() => onOpenDay(d.day)}
                accessibilityRole="button"
                accessibilityHint="Buka laporan hari itu"
                style={({ pressed }) => [styles.day, pressed && { backgroundColor: colors.pressed }]}
              >
                <View style={styles.flex}>
                  <Text style={font(600, 14.5)}>{formatDay(d.day)}</Text>
                  <Text style={font(500, 12, colors.muted)}>{countText(d.count, 0)}</Text>
                </View>
                <Text style={font(700, 14.5, d.net < 0 ? colors.loss : d.net ? colors.profit : colors.muted)}>{formatNumber(d.net)}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.muted} />
              </Pressable>
            </View>
          ))
        ) : (
          <Text style={[type.caption, styles.empty]}>Belum ada catatan di bulan ini</Text>
        )}
      </Card>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.flex}>
      <Text style={font(500, 12, colors.heroMuted)}>{label}</Text>
      <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
    </View>
  );
}

function Title({ title, value }: { title: string; value: number }) {
  return (
    <View style={styles.line}>
      <Text style={[font(800, 15.5), styles.flex]}>{title}</Text>
      <Text style={font(800, 15.5)}>{formatNumber(value)}</Text>
    </View>
  );
}

function Bar({ ratio, color = colors.profit, tall }: { ratio: number; color?: string; tall?: boolean }) {
  return (
    <View style={[styles.track, tall && styles.tall]}>
      <View style={[styles.fill, { width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

/** Terbesar di atas; batang dibandingkan dengan yang terbesar, persen dengan totalnya. */
function Parts({ title, total, parts, empty }: { title: string; total: number; parts: Part[]; empty: string }) {
  const pct = shares(parts);
  const top = Math.max(1, ...parts.map((p) => p.amount));
  return (
    <Card style={styles.card}>
      <Title title={title} value={total} />
      {parts.length ? (
        parts.map((p, i) => (
          <View key={p.id} style={styles.part}>
            <View style={styles.line}>
              <Text style={[font(600, 14.5), styles.flex]} numberOfLines={1}>{p.name}</Text>
              {pct ? <Text style={font(500, 12.5, colors.muted)}>{pct[i]}%</Text> : null}
              <Text style={font(600, 14.5, p.amount < 0 ? colors.loss : colors.ink)}>{formatNumber(p.amount)}</Text>
            </View>
            <Bar ratio={p.amount / top} />
          </View>
        ))
      ) : (
        <Text style={type.caption}>{empty}</Text>
      )}
    </Card>
  );
}

function Drawn({ drawn, net, other, next }: { drawn: number; net: number; other: number; next: number }) {
  const s = drawnState(drawn, net);
  return (
    <Card style={styles.card}>
      <Title title="Ambil pribadi" value={drawn} />
      <Bar tall ratio={s.ratio} color={s.over ? colors.loss : colors.profit} />
      <Text style={font(500, 12.5, s.over ? colors.loss : colors.muted)}>
        {s.over
          ? net > 0
            ? `Lebih ${formatNumber(s.amount)} dari untung bersih, ini memakan modal`
            : 'Belum ada untung bersih, ini memakan modal'
          : drawn > 0
            ? `Dari untung bersih ${formatNumber(net)}, tersisa ${formatNumber(s.amount)} di usaha`
            : 'Belum ada yang diambil bulan ini'}
      </Text>
      {next ? <Text style={type.caption}>{formatNumber(next)} di antaranya darurat, memotong jatah bulan depan</Text> : null}
      {other ? <Text style={type.caption}>Belum termasuk {formatNumber(other)} dari pembagian laba bulan lain</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tight: { letterSpacing: -0.5 },
  hero: { borderRadius: 24, padding: 16, gap: 2, backgroundColor: colors.ink, alignItems: 'flex-start' },
  stats: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 10 },
  diff: { marginTop: 8 },
  card: { borderRadius: 24, padding: 16, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  part: { gap: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  tall: { height: 12, borderRadius: 6 },
  fill: { height: '100%', borderRadius: 6 },
  daysTitle: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, minHeight: 56 },
  empty: { paddingHorizontal: 16, paddingBottom: 16 },
  note: { paddingHorizontal: 16 },
  wait: { marginTop: 32 },
});
