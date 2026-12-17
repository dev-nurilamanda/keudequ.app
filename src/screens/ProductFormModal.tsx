import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PillButton } from '../components/PillButton';
import { TextField } from '../components/TextField';
import { formatRupiah, parseQty, parseRupiah } from '../lib/format';
import { addProduct, removeProduct, updateProduct, validateProduct, type Product } from '../lib/products';
import { colors, spacing, typography } from '../theme';

type Props = {
  bizId: string;
  visible: boolean;
  /** Produk yang diedit; null = tambah baru. */
  product: Product | null;
  onClose: () => void;
};

const warnIfRejected = (p: Promise<unknown>) =>
  p.catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));

export function ProductFormModal({ bizId, visible, product, onClose }: Props) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState('');

  useEffect(() => {
    if (!visible) return;
    setName(product?.name ?? '');
    setPrice(product ? String(product.price) : '');
    setStock(product ? String(product.stock) : '');
    setUnit(product?.unit ?? '');
  }, [visible, product]);

  const save = () => {
    const input = { name, price: parseRupiah(price), stock: parseQty(stock), unit };
    const err = validateProduct(input);
    if (err) return Alert.alert('Periksa lagi', err);
    warnIfRejected(product ? updateProduct(bizId, product.id, input) : addProduct(bizId, input));
    onClose(); // langsung tutup: data lokal sudah tersimpan walau offline
  };

  const remove = () => {
    if (!product) return;
    Alert.alert(
      `Hapus "${product.name}"?`,
      'Riwayat penjualan produk ini tetap tersimpan.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            warnIfRejected(removeProduct(bizId, product.id));
            onClose();
          },
        },
      ],
    );
  };

  const pricePreview = parseRupiah(price);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheet} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.headerAction}>Batal</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{product ? 'Ubah produk' : 'Produk baru'}</Text>
          <Pressable onPress={save} hitSlop={12}>
            <Text style={[styles.headerAction, styles.bold]}>Simpan</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <TextField label="Nama produk" placeholder="mis. Kopi Sanger" value={name} onChangeText={setName} maxLength={80} autoFocus={!product} />
          <TextField
            label="Harga jual"
            placeholder="0"
            keyboardType="number-pad"
            value={price}
            onChangeText={setPrice}
            hint={pricePreview ? formatRupiah(pricePreview) : 'Dalam Rupiah, tanpa koma'}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label="Stok" placeholder="0" keyboardType="decimal-pad" value={stock} onChangeText={setStock} />
            </View>
            <View style={styles.flex}>
              <TextField label="Satuan (opsional)" placeholder="gelas, pcs, kg" value={unit} onChangeText={setUnit} maxLength={20} />
            </View>
          </View>

          <View style={{ height: spacing.md }} />
          <PillButton title={product ? 'Simpan perubahan' : 'Tambah produk'} onPress={save} />
          {product ? <PillButton title="Hapus produk" variant="secondary" onPress={remove} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  headerTitle: { ...typography.body, fontWeight: '600', color: colors.label },
  headerAction: { ...typography.body, color: colors.primary },
  bold: { fontWeight: '600' },
  body: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
