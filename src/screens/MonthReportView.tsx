import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { monthRange } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { drawnState, monthReport, shares, type Part } from '../lib/monthReport';
import { formatDay } from '../lib/reports';
import { useMonthSales } from '../lib/sales';
import { useJournalSince } from '../lib/walletStore';
import { colors, font, type } from '../theme';

const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long' });

type Props = {
  bizId: string;
  month: string;
  /** Ambil pribadi hanya untuk pemilik. */
  isOwner: boolean;
  onOpenDay: (day: string) => void;
};

/** Laporan > Bulan (Nuril 26 Des, docs/design/laporan-bulan/draf.png). Dipasang hanya saat dipilih, jadi data sebulan tidak dimuat percuma. */
export function MonthReportView({ bizId, month, isOwner, onOpenDay }: Props) {
  const { from, to } = monthRange(month);
  const { sales, error: salesError } = useMonthSales(bizId, month);
  const { journals, error: journalError } = useJournalSince(bizId, from, to);
  const r = useMemo(() => (sales && journals ? monthReport(month, sales, journals) : null), [month, sales, journals]);
  const error = salesError ?? journalError;
  if (error) return <Text style={[font(600, 13, colors.loss), styles.note]}>Data gagal dimuat: {error}</Text>;
  if (!r) return <ActivityIndicator style={styles.wait} color={colors.ink} />;

  const [y, m] = month.split('-').map(Number);
  const net = r.netProfit;
  return (
    <>
      <View style={styles.hero}>
        <Text style={font(500, 14, '#FFFFFF')}>Untung bersih {MONTH.format(new Date(y, m - 1, 1))}</Text>
        <Text style={[font(800, 27, !net ? colors.heroMuted : net < 0 ? '#FF8A80' : colors.mint), styles.tight]} numberOfLines={1} adjustsFontSizeToFit>
          {formatRupiah(net)}
        </Text>
        <View style={styles.stats}>
          <Stat label="Pendapatan" value={r.revenue} />
          <Stat label="HPP" value={r.cost} />
          <Stat label="Pengeluaran" value={r.expense} />
        </View>
        {r.drawerDiff ? (
          <Text style={[font(500, 12.5, colors.heroMuted), styles.diff]}>
            Termasuk selisih laci {r.drawerDiff > 0 ? '+' : '−'}{formatNumber(Math.abs(r.drawerDiff))}
          </Text>
        ) : null}
      </View>

      <Parts title="Untung per sumber" total={r.revenue - r.cost} parts={r.sources} empty="Belum ada penjualan" />
      <Parts title="Pengeluaran per jenis" total={r.expense} parts={r.expenses} empty="Tidak ada pengeluaran" />
      {isOwner ? <Drawn drawn={r.drawn} net={net} /> : null}

      <Card>
        <Text style={[font(800, 15.5), styles.daysTitle]}>Untung per hari</Text>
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
                <Text style={[font(600, 14.5), styles.flex]}>{formatDay(d.day)}</Text>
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

function Drawn({ drawn, net }: { drawn: number; net: number }) {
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
  day: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, minHeight: 48 },
  empty: { paddingHorizontal: 16, paddingBottom: 16 },
  note: { paddingHorizontal: 16 },
  wait: { marginTop: 32 },
});
