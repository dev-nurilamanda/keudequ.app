import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { ChipRow } from '../components/Chip';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { DEFAULT_CATEGORY_FOR, TYPE_LABEL, mergeCategories } from '../lib/categories';
import { formatRupiah, parseQty } from '../lib/format';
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
import { colors, font } from '../theme';

type Props = {
  bizId: string;
  visible: boolean;
  /** Produk yang diedit; null = tambah baru. */
  product: Product | null;
  /** Semua produk, untuk daftar kategori & sumber yang pernah dipakai. */
  allProducts: Product[];
  onClose: () => void;
};

const PLACEHOLDER: Record<ProductType, string> = {
  goods: 'mis. Tempered glass Redmi Note 13',
  digital: 'mis. Telkomsel 10rb',
  service: 'mis. Ganti LCD Samsung A15',
};

/** Sumber modal umum di konter; yang pernah dipakai ikut muncul. */
const DEFAULT_SOURCES = ['WeKios', 'Digipos', 'Grosir'];

const warnIfRejected = (p: Promise<unknown>) =>
  p.catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));

export function ProductFormModal({ bizId, visible, product, allProducts, onClose }: Props) {
  const [kind, setKind] = useState<ProductType>('goods');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [source, setSource] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState('');

  const categories = useMemo(() => mergeCategories(allProducts.map((p) => p.category)), [allProducts]);
  const sources = useMemo(
    () => [...new Set([...DEFAULT_SOURCES, ...allProducts.map((p) => p.source).filter((s): s is string => !!s)])],
    [allProducts],
  );

  useEffect(() => {
    if (!visible) return;
    const t = product?.type ?? 'goods';
    setKind(t);
    setName(product?.name ?? '');
    setCategory(product?.category ?? DEFAULT_CATEGORY_FOR[t]);
    setCustomCategory('');
    setSource(product?.source ?? '');
    setPrice(product ? String(product.price) : '');
    setCost(product?.cost !== undefined ? String(product.cost) : '');
    setStock(product?.stock !== undefined ? String(product.stock) : '');
    setUnit(product?.unit ?? '');
  }, [visible, product]);

  const changeType = (t: ProductType) => {
    setKind(t);
    // Kategori ikut menyesuaikan selama pengguna belum memilih sendiri.
    if (!product && category === DEFAULT_CATEGORY_FOR[kind]) setCategory(DEFAULT_CATEGORY_FOR[t]);
  };

  const input: ProductInput = {
    name,
    type: kind,
    category: customCategory.trim() || category,
    price: Number(price || 0),
    cost: cost ? Number(cost) : undefined,
    source,
    stock: tracksStock({ type: kind }) ? (stock.trim() ? parseQty(stock) : NaN) : undefined,
    unit: tracksStock({ type: kind }) ? unit : undefined,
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
          {product ? <PillButton title="Hapus produk" variant="danger" onPress={remove} /> : null}
        </>
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <SegmentedControl<ProductType>
            options={(['goods', 'digital', 'service'] as const).map((v) => ({ value: v, label: TYPE_LABEL[v] }))}
            value={kind}
            onChange={changeType}
          />
          <Text style={styles.hint}>
            {kind === 'goods'
              ? 'Barang fisik: stok berkurang saat terjual.'
              : kind === 'digital'
                ? 'Pulsa, kuota, token, saldo e-wallet: tanpa stok.'
                : 'Servis & jasa: tanpa stok.'}
          </Text>
        </View>

        <TextField label="Nama produk" placeholder={PLACEHOLDER[kind]} value={name} onChangeText={setName} maxLength={80} />

        <View style={styles.section}>
          <Text style={styles.label}>Sumber modal</Text>
          <Text style={styles.hint}>Tempat kamu membeli stok atau saldo. Tampil di daftar & bisa dicari.</Text>
          <View style={styles.bleed}>
            <ChipRow items={sources} value={sources.includes(source) ? source : null} onChange={(s) => setSource(s ?? '')} allLabel={false} />
          </View>
          <TextField label="Atau ketik sumber lain" placeholder="mis. Toko Jaya" value={source} onChangeText={setSource} maxLength={40} />
        </View>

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

        <View style={styles.section}>
          <Card>
            <FormRow label="Harga jual">
              <MoneyInput value={price} onChangeText={setPrice} accessibilityLabel="Harga jual" />
            </FormRow>
            <Divider />
            <FormRow label="Modal" hint="Boleh kosong, bisa diisi saat menjual">
              <MoneyInput value={cost} onChangeText={setCost} accessibilityLabel="Harga modal" />
            </FormRow>
          </Card>
          {margin !== null ? (
            <Text style={[styles.hint, font(700, 14, margin >= 0 ? colors.profit : colors.loss)]}>
              {margin >= 0 ? `Untung ${formatRupiah(margin)} per item` : `Rugi ${formatRupiah(-margin)} per item`}
            </Text>
          ) : null}
        </View>

        {tracksStock({ type: kind }) ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label="Stok" placeholder="Jumlah" keyboardType="decimal-pad" value={stock} onChangeText={setStock} />
            </View>
            <View style={styles.flex}>
              <TextField label="Satuan (boleh kosong)" placeholder="pcs, bungkus" value={unit} onChangeText={setUnit} maxLength={20} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 20, paddingBottom: 32 },
  section: { gap: 8 },
  label: { ...font(600, 14, colors.muted), marginLeft: 16 },
  hint: { ...font(500, 13, colors.muted), marginLeft: 16 },
  bleed: { marginHorizontal: -16 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
});
