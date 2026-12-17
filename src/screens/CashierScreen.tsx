import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../components/Chip';
import { GlassCard } from '../components/GlassCard';
import { ProductRow } from '../components/ProductRow';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { DEFAULT_CATEGORIES } from '../lib/categories';
import { cartCount, cartTotal, changeDue, type Cart, type CartAction } from '../lib/cart';
import { formatRupiah } from '../lib/format';
import type { Product } from '../lib/products';
import { recordSale, type PaymentMethod } from '../lib/sales';
import { filterProducts, usedCategories } from '../lib/search';
import { colors, radius, spacing, typography } from '../theme';
import { CartSheet } from './CartSheet';
import { PaymentSheet } from './PaymentSheet';

type Props = {
  bizId: string;
  uid: string;
  products: Product[] | null;
  cart: Cart;
  dispatch: (a: CartAction) => void;
  headerRight: ReactNode;
  onGoToProducts: () => void;
};

export function CashierScreen({ bizId, uid, products, cart, dispatch, headerRight, onGoToProducts }: Props) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const list = products ?? [];
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  const shown = useMemo(() => filterProducts(list, q, category), [list, q, category]);
  const qtyIn = useMemo(() => new Map(cart.map((l) => [l.productId, l.qty])), [cart]);
  const total = cartTotal(cart);
  const count = cartCount(cart);

  const confirm = (method: PaymentMethod, paid: number) => {
    const stockOf = (id: string) => list.find((p) => p.id === id)?.stock;
    try {
      const res = recordSale({ businessId: bizId, cashierUid: uid, cart, paymentMethod: method, paid, stockOf });
      res.synced.catch((e: Error) => Alert.alert('Server menolak penjualan', e.message));
      const change = changeDue(res.total, paid) ?? 0;
      dispatch({ type: 'clear' });
      setPayOpen(false);
      const lines = [`Total ${formatRupiah(res.total)}`];
      if (method === 'cash' && change > 0) lines.push(`Kembalian ${formatRupiah(change)}`);
      if (res.negativeStock.length) lines.push('⚠ Ada barang yang stoknya jadi minus. Cek stok di tab Produk.');
      Alert.alert('Penjualan tersimpan ✓', lines.join('\n'));
    } catch (e) {
      Alert.alert('Gagal menyimpan', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen title="Kasir" right={headerRight}>
      {!products ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} />
      ) : list.length === 0 ? (
        <View style={{ padding: spacing.md }}>
          <GlassCard style={{ gap: spacing.sm }}>
            <Text style={styles.title}>Belum ada produk</Text>
            <Text style={styles.muted}>Tambahkan produk dulu agar bisa dijual.</Text>
            <Pressable onPress={onGoToProducts}>
              <Text style={styles.link}>Buka tab Produk →</Text>
            </Pressable>
          </GlassCard>
        </View>
      ) : (
        <>
          <SearchField value={q} onChangeText={setQ} placeholder="Cari produk untuk dijual" />
          <View style={styles.chips}>
            <ChipRow items={cats} value={category} onChange={setCategory} />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.muted}>Tidak ada produk yang cocok.</Text>}
            renderItem={({ item }) => (
              <ProductRow
                product={item}
                inCart={qtyIn.get(item.id)}
                onPress={() => dispatch({ type: 'add', product: item })}
              />
            )}
          />
        </>
      )}

      {count > 0 ? (
        <Pressable onPress={() => setCartOpen(true)} style={({ pressed }) => [styles.cartBar, pressed && { opacity: 0.85 }]}>
          <View style={styles.cartIcon}>
            <Ionicons name="cart" size={20} color={colors.primary} />
            <Text style={styles.cartCount}>{count}</Text>
          </View>
          <Text style={styles.cartTotal}>{formatRupiah(total)}</Text>
          <Text style={styles.cartCta}>Bayar ›</Text>
        </Pressable>
      ) : null}

      <CartSheet
        visible={cartOpen}
        cart={cart}
        dispatch={dispatch}
        onClose={() => setCartOpen(false)}
        onPay={() => {
          setCartOpen(false);
          setPayOpen(true);
        }}
      />
      <PaymentSheet
        visible={payOpen}
        total={total}
        itemCount={count}
        onClose={() => setPayOpen(false)}
        onConfirm={confirm}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { paddingVertical: spacing.sm + 2 },
  list: { paddingHorizontal: spacing.md, gap: spacing.sm, paddingBottom: 96 },
  title: { ...typography.title, color: colors.label },
  muted: { ...typography.body, color: colors.secondaryLabel },
  link: { ...typography.body, fontWeight: '600', color: colors.primary },
  cartBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  cartIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md - 4,
    paddingVertical: 6,
  },
  cartCount: { fontWeight: '700', color: colors.primary },
  cartTotal: { flex: 1, ...typography.body, fontWeight: '700', color: '#fff' },
  cartCta: { ...typography.body, fontWeight: '700', color: '#fff', paddingRight: spacing.sm },
});
