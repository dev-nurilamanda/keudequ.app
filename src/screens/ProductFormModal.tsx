import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { DEFAULT_CATEGORY_FOR, TYPE_LABEL, mergeCategories } from '../lib/categories';
import { formatRupiah, parseQty, parseRupiah } from '../lib/format';
import {
  addProduct,
  removeProduct,
  tracksStock,
  updateProduct,
  validateProduct,
  type Product,
  type ProductInput,
  type ProductType,
} from '../lib/products';
import { colors, spacing, typography } from '../theme';

type Props = {
  bizId: string;
  visible: boolean;
  /** Produk yang diedit; null = tambah baru. */
  product: Product | null;
  /** Semua produk, untuk daftar kategori yang pernah dipakai. */
  allProducts: Product[];
  onClose: () => void;
};

const PLACEHOLDER: Record<ProductType, string> = {
  goods: 'mis. Tempered glass Redmi Note 13',
  digital: 'mis. Pulsa Telkomsel 10rb',
  service: 'mis. Ganti LCD Samsung A15',
};

const warnIfRejected = (p: Promise<unknown>) =>
  p.catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));

export function ProductFormModal({ bizId, visible, product, allProducts, onClose }: Props) {
  const [type, setType] = useState<ProductType>('goods');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState('');

  const categories = useMemo(() => mergeCategories(allProducts.map((p) => p.category)), [allProducts]);

  useEffect(() => {
    if (!visible) return;
    const t = product?.type ?? 'goods';
    setType(t);
    setName(product?.name ?? '');
    setCategory(product?.category ?? DEFAULT_CATEGORY_FOR[t]);
    setCustomCategory('');
    setPrice(product ? String(product.price) : '');
    setCost(product?.cost !== undefined ? String(product.cost) : '');
    setStock(product?.stock !== undefined ? String(product.stock) : '');
    setUnit(product?.unit ?? '');
  }, [visible, product]);

  const changeType = (t: ProductType) => {
    setType(t);
    // Kategori ikut menyesuaikan selama pengguna belum memilih sendiri.
    if (!product && category === DEFAULT_CATEGORY_FOR[type]) setCategory(DEFAULT_CATEGORY_FOR[t]);
  };

  const finalCategory = customCategory.trim() || category;

  const input: ProductInput = {
    name,
    type,
    category: finalCategory,
    price: parseRupiah(price),
    cost: cost.trim() ? parseRupiah(cost) : undefined,
    stock: tracksStock({ type }) ? (stock.trim() ? parseQty(stock) : NaN) : undefined,
    unit: tracksStock({ type }) ? unit : undefined,
  };

  const save = () => {
    const err = validateProduct(input);
    if (err) return Alert.alert('Periksa lagi', err);
    warnIfRejected(product ? updateProduct(bizId, product.id, input) : addProduct(bizId, input));
    onClose(); // langsung tutup: data lokal sudah tersimpan walau offline
  };

  const remove = () => {
    if (!product) return;
    Alert.alert(`Hapus "${product.name}"?`, 'Riwayat penjualan produk ini tetap tersimpan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          warnIfRejected(removeProduct(bizId, product.id));
          onClose();
        },
      },
    ]);
  };

  const margin = input.cost !== undefined && input.price > 0 ? input.price - input.cost : null;

  return (
    <Sheet
      visible={visible}
      title={product ? 'Ubah produk' : 'Produk baru'}
      onClose={onClose}
      footer={
        <>
          <PillButton title={product ? 'Simpan perubahan' : 'Simpan produk'} onPress={save} />
          {product ? <PillButton title="Hapus produk" variant="secondary" onPress={remove} /> : null}
        </>
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <Text style={styles.label}>Jenis</Text>
          <SegmentedControl<ProductType>
            options={(['goods', 'digital', 'service'] as const).map((v) => ({ value: v, label: TYPE_LABEL[v] }))}
            value={type}
            onChange={changeType}
          />
          <Text style={styles.hint}>
            {type === 'goods'
              ? 'Barang fisik: stok berkurang saat terjual.'
              : type === 'digital'
                ? 'Pulsa, kuota, token: tanpa stok.'
                : 'Servis & jasa: tanpa stok.'}
          </Text>
        </View>

        <TextField label="Nama produk" placeholder={PLACEHOLDER[type]} value={name} onChangeText={setName} maxLength={80} />

        <View style={styles.section}>
          <Text style={styles.label}>Kategori</Text>
          <View style={styles.bleed}>
            <ChipRow
              items={categories}
              value={customCategory.trim() ? null : category}
              onChange={(c) => {
                if (c) setCategory(c);
                setCustomCategory('');
              }}
              allLabel={false}
            />
          </View>
          <TextField
            label="Atau ketik kategori baru"
            placeholder="mis. Charger"
            value={customCategory}
            onChangeText={setCustomCategory}
            maxLength={40}
          />
        </View>

        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              label="Harga jual"
              placeholder="Rp"
              keyboardType="number-pad"
              value={price}
              onChangeText={setPrice}
              hint={price.trim() ? formatRupiah(parseRupiah(price)) : undefined}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label="Harga modal (opsional)"
              placeholder="Rp"
              keyboardType="number-pad"
              value={cost}
              onChangeText={setCost}
              hint={cost.trim() ? formatRupiah(parseRupiah(cost)) : undefined}
            />
          </View>
        </View>
        {margin !== null ? (
          <Text style={[styles.hint, { color: margin >= 0 ? colors.success : colors.danger }]}>
            {margin >= 0 ? `Untung ${formatRupiah(margin)} per item` : `Rugi ${formatRupiah(-margin)} per item`}
          </Text>
        ) : null}

        {tracksStock({ type }) ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label="Stok" placeholder="Jumlah" keyboardType="decimal-pad" value={stock} onChangeText={setStock} />
            </View>
            <View style={styles.flex}>
              <TextField label="Satuan (opsional)" placeholder="pcs, bungkus" value={unit} onChangeText={setUnit} maxLength={20} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  section: { gap: spacing.sm },
  label: { ...typography.caption, color: colors.secondaryLabel, marginLeft: spacing.md },
  hint: { ...typography.caption, color: colors.secondaryLabel, marginLeft: spacing.md },
  bleed: { marginHorizontal: -spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
