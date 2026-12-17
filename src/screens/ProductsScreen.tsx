import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Card } from '../components/Card';
import { ChipRow } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { ProductRow } from '../components/ProductRow';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { DEFAULT_CATEGORIES } from '../lib/categories';
import type { Product } from '../lib/products';
import { filterProducts, usedCategories } from '../lib/search';
import { colors, font, radius, type } from '../theme';
import { ProductFormModal } from './ProductFormModal';

type Props = { bizId: string; products: Product[] | null; error: string | null };

export function ProductsScreen({ bizId, products, error }: Props) {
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
      aside={
        <>
          {products ? <Text style={font(500, 14, colors.muted)}>{list.length} produk</Text> : null}
          <RoundButton name="add" label="Tambah produk" bg={colors.mint} onPress={() => open(null)} />
        </>
      }
    >
      {error ? (
        <Text style={[font(600, 15, colors.loss), styles.pad]}>Gagal memuat produk: {error}</Text>
      ) : !products ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={colors.ink} />
      ) : list.length === 0 ? (
        <View style={styles.pad}>
          <Card style={styles.empty}>
            <Text style={font(700, 18)}>Belum ada produk</Text>
            <Text style={type.caption}>
              Masukkan pulsa & kuota, token, aksesoris, rokok, dan jasa servis yang kamu jual. Isi juga sumber modalnya
              (mis. WeKios, Digipos) supaya mudah dicari.
            </Text>
            <PillButton title="Tambah produk pertama" onPress={() => open(null)} />
          </Card>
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
            ListEmptyComponent={<Text style={[type.caption, styles.center]}>Tidak ada produk yang cocok.</Text>}
            renderItem={({ item, index }) => (
              <View
                style={[{ overflow: 'hidden' }, index === 0 && styles.top, index === shown.length - 1 && styles.bottom]}
              >
                <ProductRow product={item} first={index === 0} onPress={() => open(item)} />
              </View>
            )}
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
  pad: { padding: 16 },
  empty: { padding: 20, gap: 10 },
  chips: { paddingVertical: 12 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  center: { textAlign: 'center', marginTop: 24 },
});
