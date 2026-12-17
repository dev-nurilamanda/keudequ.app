import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { PillButton } from '../components/PillButton';
import { formatRupiah } from '../lib/format';
import { useProducts, type Product } from '../lib/products';
import { colors, radius, spacing, typography } from '../theme';
import { ProductFormModal } from './ProductFormModal';

export function ProductsScreen({ bizId, canEdit }: { bizId: string; canEdit: boolean }) {
  const { products, error } = useProducts(bizId);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const open = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  if (error) return <Text style={styles.error}>Gagal memuat produk: {error}</Text>;
  if (!products) return <ActivityIndicator style={{ marginTop: spacing.xl }} />;

  return (
    <View style={styles.flex}>
      <FlatList
        data={products}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          canEdit ? <PillButton title="+ Tambah produk" onPress={() => open(null)} /> : undefined
        }
        ListEmptyComponent={
          <GlassCard>
            <Text style={styles.emptyTitle}>Belum ada produk</Text>
            <Text style={styles.muted}>
              Tambahkan barang yang kamu jual, lengkap dengan harga dan stoknya.
            </Text>
          </GlassCard>
        }
        renderItem={({ item }) => (
          <Pressable disabled={!canEdit} onPress={() => open(item)}>
            {({ pressed }) => (
              <GlassCard style={[styles.item, pressed && { opacity: 0.6 }]}>
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.price}>{formatRupiah(item.price)}</Text>
                </View>
                <View style={[styles.stockPill, item.stock <= 0 && styles.stockOut]}>
                  <Text style={[styles.stockText, item.stock <= 0 && { color: colors.danger }]}>
                    {item.stock <= 0 ? 'Habis' : `${item.stock} ${item.unit ?? ''}`.trim()}
                  </Text>
                </View>
              </GlassCard>
            )}
          </Pressable>
        )}
      />
      <ProductFormModal bizId={bizId} visible={formOpen} product={editing} onClose={() => setFormOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md - 2 },
  name: { ...typography.body, fontWeight: '600', color: colors.label },
  price: { ...typography.caption, color: colors.secondaryLabel, marginTop: 2 },
  stockPill: {
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md - 4,
    paddingVertical: spacing.xs,
  },
  stockOut: { backgroundColor: 'rgba(255,59,48,0.12)' },
  stockText: { ...typography.caption, fontWeight: '600', color: colors.success },
  emptyTitle: { ...typography.title, color: colors.label, marginBottom: spacing.xs },
  muted: { ...typography.body, color: colors.secondaryLabel },
  error: { ...typography.body, color: colors.danger, padding: spacing.md },
});
