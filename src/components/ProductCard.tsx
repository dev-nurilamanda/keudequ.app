import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { marginOf } from '../lib/categories';
import { formatNumber } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { colors, font } from '../theme';

/**
 * Satu produk (desain "pill", docs/design/produk-pill): nama selebar kartu tanpa batas baris,
 * di bawahnya pill sumber modal + stok (kiri) dan pill harga jual hitam (kanan).
 * Modal & untung tidak ditampilkan di daftar — ada di form Ubah produk. Rugi tetap diberi tanda.
 */
export function ProductCard({ product, first, dim, hideSource, onPress }: { product: Product; first: boolean; dim?: boolean; /** Sumbernya sudah jadi judul kelompok. */ hideSource?: boolean; onPress: () => void }) {
  const margin = marginOf(product);
  const loss = margin !== null && margin < 0;
  const goods = tracksStock(product);
  const stock = product.stock ?? 0;
  const empty = goods && stock <= 0;
  const stockText = goods ? (empty ? 'Stok habis' : `Stok ${formatNumber(stock)}${product.unit ? ` ${product.unit}` : ''}`) : null;

  // Tidak ada keterangan di bawah nama: harganya sebaris dengan nama, tanpa ruang kosong.
  const oneLine = hideSource && !stockText && !loss;

  const spoken = [
    product.name,
    `harga jual ${formatNumber(product.price)}`,
    loss ? `rugi ${formatNumber(-margin)}` : null,
    product.source ? `sumber ${product.source}` : null,
    stockText,
    dim ? 'tidak dijual' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [styles.card, !first && styles.border, pressed && { backgroundColor: colors.pressed }]}
    >
      <View style={[styles.inner, oneLine && styles.oneLine, dim && styles.dim]}>
        <Text style={[font(600, 15), oneLine && styles.name]}>{product.name}</Text>
        <View style={styles.bottom}>
          <View style={oneLine ? null : styles.left}>
            {product.source && !hideSource ? (
              <View style={styles.tag}>
                <Text style={font(500, 12.5, colors.muted)} numberOfLines={1}>{product.source}</Text>
              </View>
            ) : null}
            {stockText ? (
              <View style={[styles.tag, empty && styles.tagLoss]}>
                <Text style={font(500, 12.5, empty ? LOSS : colors.muted)} numberOfLines={1}>{stockText}</Text>
              </View>
            ) : null}
          </View>
          {loss ? (
            <View style={[styles.tag, styles.tagLoss]}>
              <Text style={font(600, 12.5, LOSS)} numberOfLines={1}>Rugi {formatNumber(-margin)}</Text>
            </View>
          ) : null}
          <View style={styles.price}>
            <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1}>{formatNumber(product.price)}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const LOSS = '#9B1C1C';

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
  inner: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 },
  oneLine: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingTop: 12 },
  name: { flex: 1 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  left: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { height: 26, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 13, backgroundColor: colors.field, maxWidth: '100%' },
  tagLoss: { backgroundColor: '#FDECEA' },
  price: { height: 30, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 15, backgroundColor: colors.ink },
  dim: { opacity: 0.5 },
});
