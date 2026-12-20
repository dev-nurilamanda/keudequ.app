import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { InfoLabel } from '../components/InfoTip';
import { Card, Divider } from '../components/Card';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { formatNumber, formatRupiah } from '../lib/format';
import { countText, methodKey, paymentLabel, summarize, type PaymentAccount, type Sale } from '../lib/ledger';
import { formatDay, formatShortDay, useDailySummaries, windowStart } from '../lib/reports';
import { dayKey } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { colors, font, radius, type } from '../theme';

type Props = {
  bizId: string;
  todaySales: Sale[] | null;
  accounts: PaymentAccount[];
  sync: SyncStatus;
  /** Ketuk baris hari → buka transaksi hari itu di tab Penjualan. */
  onOpenDay: (day: string) => void;
  /** Dibuka dari Lainnya → ada tombol kembali. */
  onBack?: () => void;
};

export function ReportsScreen({ bizId, todaySales, accounts, sync, onOpenDay, onBack }: Props) {
  const { days, error } = useDailySummaries(bizId, 30);
  const sales = todaySales ?? [];
  const sum = summarize(sales); // hari ini dari data lokal: langsung benar walau offline
  const today = dayKey();

  // Uang masuk per cara bayar hari ini (Tunai, tiap akun, Utang).
  const byMethod = new Map<string, { label: string; total: number }>();
  byMethod.set('cash', { label: 'Tunai', total: 0 });
  for (const a of accounts) byMethod.set(`acc_${a.id}`, { label: a.name, total: 0 });
  byMethod.set('debt', { label: 'Utang (belum dibayar)', total: 0 });
  for (const s of sales) {
    if (s.voided) continue;
    const k = methodKey(s);
    const cur = byMethod.get(k) ?? { label: paymentLabel({ ...s, debtor: undefined }), total: 0 };
    byMethod.set(k, { ...cur, total: cur.total + s.total });
  }

  const past = (days ?? []).filter((d) => d.day !== today);
  // Hari ini ikut jadi baris (dari data lokal), supaya Total = jumlah semua baris yang terlihat.
  const todayVoided = sales.filter((s) => s.voided).length;
  const rows = [
    ...(sum.count || todayVoided
      ? [{ day: today, total: sum.revenue, count: sum.count, profit: sum.profit, voided: todayVoided }]
      : []),
    ...past,
  ];
  // Rentang mulai dari data pertama bila usaha baru mulai mencatat (jangan sebut tanggal sebelum ada data).
  const from = windowStart(30);
  const oldest = rows.length ? rows[rows.length - 1].day : today;
  const fresh = oldest > from;
  const span = (a: string) => (a === today ? formatShortDay(today) : `${formatShortDay(a)} – ${formatShortDay(today)}`);
  // Riwayat belum dimuat → jangan tampilkan judul/total yang baru berisi hari ini (sempat terlihat
  // "19 Des · Rp12.000" lalu berubah jadi Rp110.000, video 42090).
  const title = !days
    ? 'Riwayat penjualan'
    : !rows.length
    ? 'Riwayat penjualan'
    : fresh
      ? `Sejak mulai mencatat · ${span(oldest)}`
      : `30 hari terakhir · ${span(from)}`;
  const sum30 = past.reduce((a, d) => a + d.total, sum.revenue);
  const profit30 = past.reduce((a, d) => a + d.profit, sum.profit);

  return (
    <Screen title="Laporan" aside={<SyncBadge status={sync} quiet />} onBack={onBack}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={font(500, 14, '#FFFFFF')}>Hari ini · {sum.count} transaksi</Text>
          <View style={styles.heroRow}>
            <Hero label="Pendapatan" value={sum.revenue} />
            <Hero label="Untung" value={sum.profit} accent={sum.count > 0} />
          </View>
        </View>

        <Text style={[type.section, styles.sectionTitle]}>Uang masuk hari ini</Text>
        <Card>
          {[...byMethod.entries()].map(([k, v], i) => (
            <View key={k}>
              {i ? <Divider /> : null}
              <View style={styles.row}>
                <Text style={[font(500, 14), styles.flex]}>{v.label}</Text>
                <Text style={font(600, 14, k === 'debt' && v.total ? colors.debt : colors.ink)}>{formatRupiah(v.total)}</Text>
              </View>
            </View>
          ))}
        </Card>

        <Text style={[type.section, styles.sectionTitle]}>{title}</Text>
        <Card>
          <View style={styles.row}>
            <View style={styles.flex}>
              <InfoLabel label="Total" style={font(600, 14)} info="Transaksi yang dibatalkan tidak dihitung." />
            </View>
            {/* Riwayat gagal dimuat → jangan tampilkan total yang hanya berisi hari ini. */}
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
            <ActivityIndicator style={{ padding: 16 }} color={colors.ink} />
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
                  onPress={() => onOpenDay(d.day)}
                  accessibilityRole="button"
                  accessibilityHint="Buka daftar transaksi hari itu"
                >
                  <View style={styles.flex}>
                    <Text style={font(500, 14)}>{d.day === today ? `Hari ini, ${formatDay(d.day)}` : formatDay(d.day)}</Text>
                    <Text style={type.tiny}>{countText(d.count, d.voided)}</Text>
                  </View>
                  {/* Hari tanpa transaksi sah: angka 0 abu-abu, bukan hijau "kabar baik". */}
                  <View style={styles.right}>
                    <Text style={font(600, 14, d.count ? colors.ink : colors.muted)}>{formatRupiah(d.total)}</Text>
                    <Text
                      style={font(600, 12, !d.count ? colors.muted : d.profit < 0 ? colors.loss : colors.profit)}
                    >
                      untung {formatNumber(d.profit)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}

function Hero({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <View style={styles.flex}>
      <Text style={font(500, 12.5, colors.heroMuted)}>{label}</Text>
      <Text style={font(800, 22, accent ? colors.mint : accent === false ? colors.heroMuted : '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>
        {formatRupiah(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
  hero: { borderRadius: radius.card, backgroundColor: colors.ink, padding: 20, gap: 12 },
  heroRow: { flexDirection: 'row', gap: 16 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
  pressed: { backgroundColor: colors.field },
});
