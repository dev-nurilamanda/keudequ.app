import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { SaleRow } from '../components/SaleRow';
import { Screen } from '../components/Screen';
import { formatRupiah } from '../lib/format';
import { formatDay, useDailySummaries } from '../lib/reports';
import { PAYMENT_LABEL, dayKey, type PaymentMethod, type Sale } from '../lib/sales';
import { colors, spacing, typography } from '../theme';

type Props = { bizId: string; todaySales: Sale[] | null; headerRight: ReactNode };

export function ReportsScreen({ bizId, todaySales, headerRight }: Props) {
  const days = useDailySummaries(bizId, 30);
  const sales = todaySales ?? [];
  const today = dayKey();

  // Hari ini dihitung dari penjualan lokal agar langsung benar walau offline.
  const byMethod = sales.reduce<Partial<Record<PaymentMethod, number>>>((m, s) => {
    m[s.paymentMethod] = (m[s.paymentMethod] ?? 0) + s.total;
    return m;
  }, {});
  const total = sales.reduce((s, x) => s + x.total, 0);
  const profit = sales.reduce((s, x) => s + x.profit, 0);
  const past = (days ?? []).filter((d) => d.day !== today);
  const sum30 = past.reduce((s, d) => s + d.total, total);

  return (
    <Screen title="Laporan" right={headerRight}>
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={{ gap: spacing.md }}>
          <Text style={styles.sectionTitle}>Hari ini</Text>
          <View style={styles.grid}>
            <Cell label="Penjualan" value={formatRupiah(total)} />
            <Cell label="Transaksi" value={String(sales.length)} />
            <Cell label="Laba kotor" value={formatRupiah(profit)} />
          </View>
          <View style={styles.divider} />
          {(['cash', 'transfer', 'qris'] as const).map((m) => (
            <View key={m} style={styles.lineRow}>
              <Text style={styles.body}>{PAYMENT_LABEL[m]}</Text>
              <Text style={styles.body}>{formatRupiah(byMethod[m] ?? 0)}</Text>
            </View>
          ))}
          <Text style={styles.caption}>Laba kotor hanya dari produk yang punya harga modal.</Text>
        </GlassCard>

        <GlassCard style={{ gap: spacing.xs }}>
          <Text style={styles.sectionTitle}>Penjualan hari ini</Text>
          {sales.length === 0 ? (
            <Text style={styles.muted}>Belum ada penjualan.</Text>
          ) : (
            sales.map((s) => <SaleRow key={s.id} sale={s} />)
          )}
        </GlassCard>

        <GlassCard style={{ gap: spacing.xs }}>
          <View style={styles.lineRow}>
            <Text style={styles.sectionTitle}>30 hari terakhir</Text>
            <Text style={styles.body}>{formatRupiah(sum30)}</Text>
          </View>
          {!days ? (
            <ActivityIndicator />
          ) : past.length === 0 ? (
            <Text style={styles.muted}>Riwayat hari sebelumnya akan muncul di sini.</Text>
          ) : (
            past.map((d) => (
              <View key={d.day} style={styles.dayRow}>
                <Text style={styles.body}>{formatDay(d.day)}</Text>
                <Text style={styles.caption}>{d.count} trx</Text>
                <Text style={[styles.body, styles.right]}>{formatRupiah(d.total)}</Text>
              </View>
            ))
          )}
        </GlassCard>
      </ScrollView>
    </Screen>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.cellValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  sectionTitle: { ...typography.title, fontSize: 20, color: colors.label },
  grid: { flexDirection: 'row', gap: spacing.md },
  cellValue: { ...typography.title, fontSize: 18, color: colors.label, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  right: { flex: 1, textAlign: 'right', fontWeight: '600' },
  body: { ...typography.body, color: colors.label },
  caption: { ...typography.caption, color: colors.secondaryLabel },
  muted: { ...typography.body, color: colors.secondaryLabel },
});
