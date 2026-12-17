import { Pressable, StyleSheet, Text, View } from 'react-native';
import { marginOf } from '../lib/categories';
import { formatNumber } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { colors, font } from '../theme';

/** Lebar kolom angka, sama untuk judul kolom & setiap baris supaya rata. */
export const PCOLS = { modal: 62, jual: 62, untung: 54, gap: 6 } as const;

/** Judul kolom di atas tabel (desain: Nama · Modal · Jual · Untung). */
export function ProductTableHeader() {
  const s = font(600, 13, colors.muted);
  return (
    <View style={[styles.line, styles.header]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[s, styles.name]}>Nama</Text>
      <Text style={[s, styles.num, { width: PCOLS.modal }]}>Modal</Text>
      <Text style={[s, styles.num, { width: PCOLS.jual }]}>Jual</Text>
      <Text style={[s, styles.num, { width: PCOLS.untung }]}>Untung</Text>
    </View>
  );
}

/** Satu produk dalam tabel: nama + sumber/stok, modal (abu), jual (tebal), untung (hijau/merah). */
export function ProductTableRow({ product, first, dim, onPress }: { product: Product; first: boolean; dim?: boolean; onPress: () => void }) {
  const margin = marginOf(product);
  const goods = tracksStock(product);
  const stock = product.stock ?? 0;
  const stockText = goods ? (stock <= 0 ? 'Stok habis' : `Stok ${formatNumber(stock)}${product.unit ? ` ${product.unit}` : ''}`) : null;
  const sub = [product.source, stockText].filter(Boolean).join(' · ');
  const untungColor = margin === null ? colors.muted : margin < 0 ? colors.loss : colors.profit;

  const spoken = [
    product.name,
    product.cost !== undefined ? `modal ${formatNumber(product.cost)}` : 'modal belum diisi',
    `jual ${formatNumber(product.price)}`,
    margin === null ? null : margin < 0 ? `rugi ${formatNumber(-margin)}` : `untung ${formatNumber(margin)}`,
    dim ? 'tidak dijual' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [styles.line, styles.row, !first && styles.border, pressed && { backgroundColor: colors.field }]}
    >
      <View style={[styles.name, dim && styles.dim]}>
        <Text style={font(600, 16)} numberOfLines={2}>{product.name}</Text>
        {sub ? (
          <Text style={font(500, 13, goods && stock <= 0 ? colors.loss : colors.muted)} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Text style={[font(500, 15, colors.muted), styles.num, { width: PCOLS.modal }, dim && styles.dim]} numberOfLines={1}>
        {product.cost !== undefined ? formatNumber(product.cost) : '—'}
      </Text>
      <Text style={[font(700, 15), styles.num, { width: PCOLS.jual }, dim && styles.dim]} numberOfLines={1}>
        {formatNumber(product.price)}
      </Text>
      <Text style={[font(700, 15, untungColor), styles.num, { width: PCOLS.untung }, dim && styles.dim]} numberOfLines={1}>
        {margin === null ? '—' : formatNumber(margin)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: PCOLS.gap, paddingHorizontal: 16 },
  header: { paddingHorizontal: 32, paddingBottom: 4 },
  row: { minHeight: 64, paddingVertical: 10, backgroundColor: colors.card },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flex: 1, gap: 2 },
  num: { textAlign: 'right' },
  dim: { opacity: 0.5 },
});
