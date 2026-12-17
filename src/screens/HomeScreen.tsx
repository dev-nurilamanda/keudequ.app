import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { ProductRow } from '../components/ProductRow';
import { SaleRow } from '../components/SaleRow';
import { Screen } from '../components/Screen';
import { formatRupiah } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import type { Sale } from '../lib/sales';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  businessName: string;
  products: Product[] | null;
  todaySales: Sale[] | null;
  headerRight: ReactNode;
  onSell: () => void;
  onOpenProducts: () => void;
  onOpenReports: () => void;
};

const GREETING_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

export function HomeScreen({ businessName, products, todaySales, headerRight, onSell, onOpenProducts, onOpenReports }: Props) {
  const sales = todaySales ?? [];
  const total = sales.reduce((s, x) => s + x.total, 0);
  const profit = sales.reduce((s, x) => s + x.profit, 0);
  const hasCost = sales.some((x) => x.items.some((i) => i.cost !== undefined));
  const lowStock = useMemo(
    () =>
      (products ?? [])
        .filter((p) => tracksStock(p) && (p.stock ?? 0) <= 3)
        .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0))
        .slice(0, 5),
    [products],
  );

  return (
    <Screen title={businessName} subtitle={GREETING_FMT.format(new Date())} right={headerRight}>
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.hero}>
          <Text style={styles.caption}>Penjualan hari ini</Text>
          <Text style={styles.big}>{formatRupiah(total)}</Text>
          <View style={styles.statRow}>
            <Stat label="Transaksi" value={String(sales.length)} />
            <Stat label="Laba kotor" value={hasCost ? formatRupiah(profit) : '—'} />
          </View>
        </GlassCard>

        <Pressable onPress={onSell} style={({ pressed }) => [styles.sell, pressed && { opacity: 0.85 }]}>
          <Ionicons name="cart" size={24} color="#fff" />
          <Text style={styles.sellText}>Mulai jual</Text>
        </Pressable>

        {lowStock.length ? (
          <Section title="Stok menipis" action="Lihat produk" onAction={onOpenProducts}>
            <View style={{ gap: spacing.sm }}>
              {lowStock.map((p) => (
                <ProductRow key={p.id} product={p} />
              ))}
            </View>
          </Section>
        ) : null}

        <Section title="Transaksi terakhir" action={sales.length ? 'Laporan' : undefined} onAction={onOpenReports}>
          <GlassCard>
            {sales.length === 0 ? (
              <Text style={styles.muted}>Belum ada penjualan hari ini.</Text>
            ) : (
              sales.slice(0, 5).map((s) => <SaleRow key={s.id} sale={s} />)
            )}
          </GlassCard>
        </Section>
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action ? (
          <Pressable onPress={onAction} hitSlop={8}>
            <Text style={styles.link}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  hero: { gap: spacing.xs, padding: spacing.lg },
  caption: { ...typography.caption, color: colors.secondaryLabel },
  big: { fontSize: 36, fontWeight: '700', color: colors.label },
  statRow: { flexDirection: 'row', marginTop: spacing.sm, gap: spacing.md },
  stat: { flex: 1 },
  statValue: { ...typography.title, color: colors.label, marginTop: 2 },
  sell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: spacing.md + 2,
  },
  sellText: { ...typography.title, color: '#fff' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xs },
  sectionTitle: { ...typography.title, fontSize: 20, color: colors.label },
  link: { ...typography.body, color: colors.primary },
  muted: { ...typography.body, color: colors.secondaryLabel },
});
