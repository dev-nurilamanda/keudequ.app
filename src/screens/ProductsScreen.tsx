import { useMemo, useState } from 'react';
import { ActivityIndicator, SectionList, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../components/Chip';
import { EmptyProducts } from '../components/EmptyProducts';
import { PillButton } from '../components/PillButton';
import { ProductTableHeader, ProductTableRow } from '../components/ProductTableRow';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { DEFAULT_CATEGORIES, groupProducts } from '../lib/categories';
import type { Product } from '../lib/products';
import { filterProducts, usedCategories } from '../lib/search';
import { colors, font, radius, type } from '../theme';
import { ProductFormModal } from './ProductFormModal';

type Props = { bizId: string; products: Product[] | null; error: string | null };

/** Daftar produk (desain Nuril): tabel modal · jual · untung, dikelompokkan per kategori. */
export function ProductsScreen({ bizId, products, error }: Props) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const list = products ?? [];
  const selling = list.filter((p) => p.active !== false).length;
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  const sections = useMemo(() => groupProducts(filterProducts(list, q, category)), [list, q, category]);

  const open = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  return (
    <Screen
      title="Produk"
      aside={products && list.length ? <Text style={font(500, 15, colors.muted)}>{selling} dijual</Text> : null}
    >
      {error ? (
        <Text style={[font(600, 15, colors.loss), styles.pad]}>Gagal memuat produk: {error}</Text>
      ) : !products ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={colors.ink} />
      ) : list.length === 0 ? (
        <EmptyProducts onAdd={() => open(null)} />
      ) : (
        <>
          <SearchField value={q} onChangeText={setQ} placeholder="Cari nama atau provider" />
          <View style={styles.chips}>
            <ChipRow items={cats} value={category} onChange={setCategory} />
          </View>
          <ProductTableHeader />
          <SectionList
            sections={sections}
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            stickySectionHeadersEnabled={false}
            ListEmptyComponent={<Text style={[type.caption, styles.center]}>Tidak ada produk yang cocok.</Text>}
            renderSectionHeader={({ section }) => (
              <Text style={[type.section, styles.sectionTitle, section.inactive && { color: colors.muted }]}>
                {section.title}
              </Text>
            )}
            renderItem={({ item, index, section }) => (
              <View
                style={[
                  styles.clip,
                  index === 0 && styles.top,
                  index === section.data.length - 1 && styles.bottom,
                ]}
              >
                <ProductTableRow product={item} first={index === 0} dim={section.inactive} onPress={() => open(item)} />
              </View>
            )}
          />
          <View style={styles.footer}>
            <PillButton title="Tambah produk" onPress={() => open(null)} />
          </View>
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
  pad: { padding: 16 },
  chips: { paddingVertical: 12 },
  list: { paddingHorizontal: 16, paddingBottom: 16 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  clip: { overflow: 'hidden' },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  center: { textAlign: 'center', marginTop: 24 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
});
