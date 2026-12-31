import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { formatRupiah } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { colors, font } from '../theme';

/**
 * Baris produk di dalam kartu putih: nama, keterangan (sumber · kategori · stok), harga.
 * `inCart` menampilkan jumlah di keranjang (layar Pilih produk).
 */
export function ProductRow({
  product,
  first,
  onPress,
  inCart,
  bySource,
  byCategory,
}: {
  product: Product;
  first: boolean;
  onPress: () => void;
  inCart?: number;
  /** Sumber dan kategorinya sudah terlihat di judul dan chip. */
  bySource?: boolean;
  /** Kategorinya sudah menjadi judul bagian. */
  byCategory?: boolean;
}) {
  const stock = product.stock ?? 0;
  const goods = tracksStock(product);
  const stockText = goods ? (stock <= 0 ? 'Stok habis' : `Stok ${stock}${product.unit ? ` ${product.unit}` : ''}`) : null;
  const meta = [...(bySource ? [] : [product.source, byCategory ? undefined : product.category]), stockText].filter(Boolean).join(' · ');
  const warn = goods && stock <= 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !first && styles.border, pressed && { backgroundColor: colors.pressed }]}
    >
      <View style={styles.flex}>
        {/* Nama panjang ("Paket data Telkomsel Combo Sakti 14GB 30 hari") boleh 2 baris, tidak terpotong. */}
        <Text style={[font(600, 15), styles.name]} numberOfLines={2}>{product.name}</Text>
        {meta ? <Text style={font(500, 12.5, warn ? colors.loss : colors.muted)} numberOfLines={1}>{meta}</Text> : null}
      </View>
      <View style={styles.right}>
        <Text style={font(700, 15)}>{formatRupiah(product.price)}</Text>
        {inCart ? (
          <View style={styles.badge}>
            <Text style={font(700, 12, colors.ink)}>×{inCart}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  name: { lineHeight: 20 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.card,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
  flex: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 4 },
  badge: { backgroundColor: colors.mint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
});
