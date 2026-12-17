import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../components/Chip';
import { GlassCard } from '../components/GlassCard';
import { IconButton } from '../components/IconButton';
import { PillButton } from '../components/PillButton';
import { ProductRow } from '../components/ProductRow';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { DEFAULT_CATEGORIES } from '../lib/categories';
import type { Product } from '../lib/products';
import { filterProducts, usedCategories } from '../lib/search';
import { colors, spacing, typography } from '../theme';
import { ProductFormModal } from './ProductFormModal';

type Props = { bizId: string; products: Product[] | null; error: string | null; headerRight: ReactNode };

export function ProductsScreen({ bizId, products, error, headerRight }: Props) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const list = products ?? [];
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  const shown = useMemo(() => filterProducts(list, q, category), [list, q, category]);

  const open = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  return (
    <Screen
      title="Produk"
      subtitle={products ? `${list.length} produk` : undefined}
      right={
        <>
          {headerRight}
          <IconButton name="add" label="Tambah produk" filled onPress={() => open(null)} />
        </>
      }
    >
      {error ? (
        <Text style={styles.error}>Gagal memuat produk: {error}</Text>
      ) : !products ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} />
      ) : list.length === 0 ? (
        <View style={styles.pad}>
          <GlassCard style={{ gap: spacing.md }}>
            <Text style={styles.emptyTitle}>Belum ada produk</Text>
            <Text style={styles.muted}>
              Masukkan barang (aksesoris, rokok), produk digital (pulsa, kuota), dan jasa servis yang kamu jual.
            </Text>
            <PillButton title="Tambah produk pertama" onPress={() => open(null)} />
          </GlassCard>
        </View>
      ) : (
        <>
          <SearchField value={q} onChangeText={setQ} />
          <View style={styles.chips}>
            <ChipRow items={cats} value={category} onChange={setCategory} />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.muted}>Tidak ada produk yang cocok.</Text>}
            renderItem={({ item }) => <ProductRow product={item} onPress={() => open(item)} />}
          />
        </>
      )}
      <ProductFormModal
        bizId={bizId}
        visible={formOpen}
        product={editing}
        allProducts={list}
        onClose={() => setFormOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.md },
  chips: { paddingVertical: spacing.sm + 2 },
  list: { paddingHorizontal: spacing.md, gap: spacing.sm, paddingBottom: spacing.lg },
  emptyTitle: { ...typography.title, color: colors.label },
  muted: { ...typography.body, color: colors.secondaryLabel, textAlign: 'left' },
  error: { ...typography.body, color: colors.danger, padding: spacing.md },
});
