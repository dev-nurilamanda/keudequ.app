import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatRupiah } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { colors, radius, spacing, typography } from '../theme';

const TYPE_ICON = {
  goods: { name: 'cube-outline', color: colors.primary },
  digital: { name: 'flash-outline', color: colors.digital },
  service: { name: 'construct-outline', color: colors.service },
} as const;

/** Baris produk: ikon jenis, nama, kategori, harga, dan status stok. */
export function ProductRow({
  product,
  onPress,
  trailing,
  inCart,
}: {
  product: Product;
  onPress?: () => void;
  /** Isi kanan pengganti label stok (mis. jumlah di keranjang). */
  trailing?: React.ReactNode;
  inCart?: number;
}) {
  const icon = TYPE_ICON[product.type];
  const stock = product.stock ?? 0;
  const out = tracksStock(product) && stock <= 0;
  const low = tracksStock(product) && stock > 0 && stock <= 3;

  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <View style={[styles.icon, { backgroundColor: `${icon.color}1A` }]}>
        <Ionicons name={icon.name} size={20} color={icon.color} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>{product.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {formatRupiah(product.price)} · {product.category}
        </Text>
      </View>
      {trailing ??
        (inCart ? (
          <View style={[styles.pill, { backgroundColor: colors.primary }]}>
            <Text style={[styles.pillText, { color: '#fff' }]}>×{inCart}</Text>
          </View>
        ) : tracksStock(product) ? (
          <View style={[styles.pill, out ? styles.pillOut : low ? styles.pillLow : styles.pillOk]}>
            <Text style={[styles.pillText, { color: out ? colors.danger : low ? colors.warning : colors.success }]}>
              {out ? 'Habis' : `${stock} ${product.unit ?? ''}`.trim()}
            </Text>
          </View>
        ) : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 4,
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  name: { ...typography.body, fontWeight: '600', color: colors.label },
  meta: { ...typography.caption, color: colors.secondaryLabel, marginTop: 2 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm + 2, paddingVertical: 4 },
  pillOk: { backgroundColor: 'rgba(52,199,89,0.12)' },
  pillLow: { backgroundColor: 'rgba(255,149,0,0.14)' },
  pillOut: { backgroundColor: 'rgba(255,59,48,0.12)' },
  pillText: { ...typography.caption, fontWeight: '700' },
});
