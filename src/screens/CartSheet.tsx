import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { cartCount, cartTotal, type Cart, type CartAction } from '../lib/cart';
import { formatRupiah, parseRupiah } from '../lib/format';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  cart: Cart;
  dispatch: (a: CartAction) => void;
  onClose: () => void;
  onPay: () => void;
};

/** Tinjau keranjang: ubah jumlah, ubah harga (pulsa/servis), hapus baris. */
export function CartSheet({ visible, cart, dispatch, onClose, onPay }: Props) {
  const total = cartTotal(cart);
  return (
    <Sheet
      visible={visible}
      title="Keranjang"
      closeLabel="Tutup"
      onClose={onClose}
      footer={
        <>
          <PillButton title={`Bayar · ${formatRupiah(total)}`} onPress={onPay} disabled={cart.length === 0} />
          {cart.length ? (
            <PillButton title="Kosongkan keranjang" variant="secondary" onPress={() => dispatch({ type: 'clear' })} />
          ) : null}
        </>
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {cart.length === 0 ? <Text style={styles.muted}>Keranjang kosong.</Text> : null}
        {cart.map((l) => (
          <View key={l.productId} style={styles.line}>
            <View style={styles.lineTop}>
              <Text style={styles.name} numberOfLines={2}>{l.name}</Text>
              <Pressable
                onPress={() => dispatch({ type: 'remove', productId: l.productId })}
                hitSlop={10}
                accessibilityLabel={`Hapus ${l.name}`}
              >
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </View>
            <View style={styles.lineBottom}>
              <View style={styles.priceBox}>
                <Text style={styles.rp}>Rp</Text>
                <TextInput
                  value={String(l.price)}
                  onChangeText={(t) => dispatch({ type: 'setPrice', productId: l.productId, price: parseRupiah(t) })}
                  keyboardType="number-pad"
                  style={styles.priceInput}
                  accessibilityLabel={`Harga ${l.name}`}
                  selectTextOnFocus
                />
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => dispatch({ type: 'setQty', productId: l.productId, qty: l.qty - 1 })}
                  style={styles.stepBtn}
                  accessibilityLabel="Kurangi"
                >
                  <Ionicons name="remove" size={18} color={colors.primary} />
                </Pressable>
                <Text style={styles.qty}>{l.qty}</Text>
                <Pressable
                  onPress={() => dispatch({ type: 'setQty', productId: l.productId, qty: l.qty + 1 })}
                  style={styles.stepBtn}
                  accessibilityLabel="Tambah"
                >
                  <Ionicons name="add" size={18} color={colors.primary} />
                </Pressable>
              </View>
            </View>
            <Text style={styles.subtotal}>{formatRupiah(l.price * l.qty)}</Text>
          </View>
        ))}
        {cart.length ? (
          <Text style={styles.muted}>{cartCount(cart)} item · harga bisa diubah langsung di kolom Rp.</Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.sm },
  muted: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'center', marginTop: spacing.sm },
  line: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.md,
    gap: spacing.sm,
  },
  lineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  name: { flex: 1, ...typography.body, fontWeight: '600', color: colors.label },
  lineBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.fill,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md - 4,
    minWidth: 130,
  },
  rp: { ...typography.body, color: colors.secondaryLabel },
  priceInput: { flex: 1, ...typography.body, color: colors.label, paddingVertical: 6, marginLeft: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { ...typography.body, fontWeight: '700', minWidth: 24, textAlign: 'center', color: colors.label },
  subtotal: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'right' },
});
