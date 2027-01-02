import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, SectionList, StyleSheet, Text, View } from 'react-native';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { Card } from '../components/Card';
import { ChipRow } from '../components/Chip';
import { EmptyProducts } from '../components/EmptyProducts';
import { ProductCard } from '../components/ProductCard';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { Select } from '../components/Select';
import { useTabBarHeight } from '../components/TabBar';
import { DEFAULT_CATEGORIES, groupProducts } from '../lib/categories';
import type { Product } from '../lib/products';
import { byMaker, bySource, filterProducts, inSource, sourceChoices, usedCategories } from '../lib/search';
import { colors, font, radius, type } from '../theme';
import { ProductFormModal } from './ProductFormModal';

const NO_PRODUCTS: Product[] = [];
const NO_NAMES: string[] = [];
/** Bukan nama sumber: kunci sumber selalu huruf kecil. */
const ALL = 'SEMUA';

type Props = { bizId: string; products: Product[] | null; sourceOrder: string[]; error: string | null; walletNames?: string[] };

/** Daftar produk (desain Nuril "pill"): nama + harga jual, dikelompokkan per kategori. */
export const ProductsScreen = memo(function ProductsScreen({ bizId, products, sourceOrder, error, walletNames = NO_NAMES }: Props) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const tabBar = useTabBarHeight();
  const all = products ?? NO_PRODUCTS;
  // Satu sumber modal saja; null = Semua, '' = Lainnya. Sumber yang produknya habis lepas sendiri.
  const [picked, setPicked] = useState<string | null>(null);
  const sources = useMemo(() => sourceChoices(all, sourceOrder, DEFAULT_CATEGORIES), [all, sourceOrder]);
  const source = sources.some((s) => s.key === picked) ? picked : null;
  const list = useMemo(() => (source === null ? all : all.filter((p) => inSource(p, source))), [all, source]);
  const selling = list.filter((p) => p.active !== false).length;
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  // Kategori dipilih dan sumbernya lebih dari satu: dipisah per sumber, bukan satu kelompok campur.
  const sections = useMemo<{ title: string; data: Product[]; inactive: boolean; bySource?: boolean }[]>(() => {
    const groups = groupProducts(filterProducts(list, q, category));
    if (!category) return groups;
    return groups.flatMap((g) => (g.inactive ? null : (bySource(g.data) ?? byMaker(g.data, category))?.map((s) => ({ ...s, inactive: false }))) ?? [g]);
  }, [list, q, category]);

  const open = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  return (
    <Screen
      title="Produk"
      aside={
        products && all.length ? (
          <>
            <Text style={font(500, 14, colors.muted)}>{selling} dijual</Text>
            <RoundButton name="add" label="Tambah produk" onPress={() => open(null)} />
          </>
        ) : null
      }
    >
      {error ? (
        <Text style={[font(600, 14, colors.loss), styles.pad]}>Gagal memuat produk: {error}</Text>
      ) : !products ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={colors.ink} />
      ) : all.length === 0 ? (
        <View style={[styles.flex, { paddingBottom: tabBar }]}>
          <EmptyProducts onAdd={() => open(null)} />
        </View>
      ) : (
        <>
          <View style={styles.search}>
            <SearchField value={q} onChangeText={setQ} placeholder="Cari nama atau provider" />
          </View>
          <BottomEdge>
            {(space) => (
              <SectionList
                sections={sections}
                keyExtractor={(p) => p.id}
                contentContainerStyle={[styles.list, { paddingBottom: space + RISE }]}
                keyboardShouldPersistTaps="handled"
                stickySectionHeadersEnabled={false}
                // Kategori ikut naik saat digulir; hanya kolom cari yang diam (Nuril 25 Des).
                ListHeaderComponent={
                  <>
                    {sources.length > 1 ? (
                      <Card style={styles.source}>
                        <Select
                          label="Sumber modal"
                          options={[{ value: ALL, title: 'Semua', right: String(all.length) }, ...sources.map((s) => ({ value: s.key, title: s.label, right: String(s.count) }))]}
                          value={source ?? ALL}
                          onChange={(v) => {
                            setPicked(v === ALL ? null : v);
                            setCategory(null);
                          }}
                        />
                      </Card>
                    ) : null}
                    <View style={styles.chips}>
                      <ChipRow items={cats} value={category} onChange={setCategory} />
                    </View>
                  </>
                }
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
                    <ProductCard product={item} first={index === 0} dim={section.inactive} hideSource={section.bySource || source !== null} onPress={() => open(item)} />
                  </View>
                )}
              />
            )}
          </BottomEdge>
        </>
      )}
      <ProductFormModal
        bizId={bizId}
        visible={formOpen}
        product={editing}
        allProducts={all}
        walletNames={walletNames}
        onClose={() => setFormOpen(false)}
      />
    </Screen>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16 },
  search: { paddingBottom: 8 },
  source: { marginTop: 4, marginBottom: 6 },
  chips: { marginHorizontal: -16, paddingTop: 4 },
  list: { paddingHorizontal: 16 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  clip: { overflow: 'hidden' },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  center: { textAlign: 'center', marginTop: 24 },
});
