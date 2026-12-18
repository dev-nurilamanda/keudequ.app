import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PickerMenu, PickerRow, type ViewHandle } from '../components/Picker';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import {
  DEFAULT_CATEGORY_FOR,
  DEFAULT_PROVIDERS,
  DEFAULT_SOURCES,
  TYPE_HINT,
  TYPE_LABEL,
  marginOf,
  mergeCategories,
  mergeOptions,
  pickOrAdd,
  showProvider,
} from '../lib/categories';
import { formatRupiah, parseQty } from '../lib/format';
import { placeMenu } from '../lib/placement';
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
import { colors, font, radius } from '../theme';

type Props = {
  bizId: string;
  visible: boolean;
  /** Produk yang diedit; null = tambah baru. */
  product: Product | null;
  /** Semua produk, untuk daftar kategori, provider & sumber yang pernah dipakai. */
  allProducts: Product[];
  onClose: () => void;
};

const TYPES: ProductType[] = ['goods', 'digital', 'service'];

const PLACEHOLDER: Record<ProductType, string> = {
  goods: 'mis. Casing Redmi 13',
  digital: 'mis. Telkomsel 10rb',
  service: 'mis. Ganti LCD A15',
};

type Field = 'type' | 'category' | 'provider' | 'source';

const warnIfRejected = (p: Promise<unknown>) =>
  p.catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));

/** Tambah / ubah produk (desain Nuril): kartu pilihan, kartu harga, untung/rugi, "Masih dijual". */
export function ProductFormModal({ bizId, visible, product, allProducts, onClose }: Props) {
  const [kind, setKind] = useState<ProductType>('goods');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [provider, setProvider] = useState('');
  const [source, setSource] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState('');
  const [active, setActive] = useState(true);
  // Pilihan yang baru diketik di menu ikut tampil walau belum dipakai produk mana pun.
  const [added, setAdded] = useState<Record<Field, string[]>>({ type: [], category: [], provider: [], source: [] });
  // Posisi baris yang diketuk (relatif ke wadah); posisi menu dihitung dari sini setiap render.
  const [menu, setMenu] = useState<{ field: Field; rowTop: number; rowBottom: number } | null>(null);
  const [boxH, setBoxH] = useState(0);

  const options: Record<Field, string[]> = useMemo(
    () => ({
      type: TYPES,
      category: mergeCategories([...allProducts.map((p) => p.category), ...added.category]),
      provider: mergeOptions(DEFAULT_PROVIDERS, [...allProducts.map((p) => p.provider), ...added.provider]),
      source: mergeOptions(DEFAULT_SOURCES, [...allProducts.map((p) => p.source), ...added.source]),
    }),
    [allProducts, added],
  );

  useEffect(() => {
    if (!visible) return;
    const t = product?.type ?? 'goods';
    setKind(t);
    setName(product?.name ?? '');
    setCategory(product?.category ?? DEFAULT_CATEGORY_FOR[t]);
    setProvider(product?.provider ?? '');
    setSource(product?.source ?? '');
    setPrice(product ? String(product.price) : '');
    setCost(product?.cost !== undefined ? String(product.cost) : '');
    setStock(product?.stock !== undefined ? String(product.stock) : '');
    setUnit(product?.unit ?? '');
    setActive(product?.active !== false);
    setAdded({ type: [], category: [], provider: [], source: [] });
    setMenu(null);
  }, [visible, product]);

  const withProvider = showProvider(category, provider);
  const goods = tracksStock({ type: kind });

  const input: ProductInput = {
    name,
    type: kind,
    category,
    // Provider tersembunyi (bukan pulsa & data) tidak disimpan.
    provider: withProvider ? provider : undefined,
    price: Number(price || 0),
    cost: cost ? Number(cost) : undefined,
    source,
    stock: goods ? (stock.trim() ? parseQty(stock) : NaN) : undefined,
    unit: goods ? unit : undefined,
    active,
  };
  const margin = price ? marginOf(input) : null;
  const loss = margin !== null && margin < 0;

  // --- Menu pilihan: posisinya diukur dari baris yang diketuk ---
  const box = useRef<ViewHandle>(null);
  const rows = {
    type: useRef<ViewHandle>(null),
    category: useRef<ViewHandle>(null),
    provider: useRef<ViewHandle>(null),
    source: useRef<ViewHandle>(null),
  };
  const openMenu = (field: Field) => {
    const row = rows[field].current;
    const wrap = box.current;
    if (!row || !wrap) return;
    Keyboard.dismiss(); // menu dibuka dengan ruang penuh; bila keyboard muncul lagi, posisinya dihitung ulang
    wrap.measureInWindow((_wx, wy) => {
      row.measureInWindow((_x, y, _w, h) => setMenu({ field, rowTop: y - wy, rowBottom: y - wy + h }));
    });
  };
  const setters: Record<Field, (v: string) => void> = {
    type: (v) => {
      const t = v as ProductType;
      // Kategori ikut menyesuaikan selama masih kategori bawaan jenis sebelumnya.
      if (category === DEFAULT_CATEGORY_FOR[kind]) setCategory(DEFAULT_CATEGORY_FOR[t]);
      setKind(t);
    },
    category: setCategory,
    provider: setProvider,
    source: setSource,
  };
  const pick = (v: string) => {
    if (menu) setters[menu.field](v);
    setMenu(null);
  };
  const add = (typed: string) => {
    if (!menu) return;
    const v = pickOrAdd(options[menu.field], typed);
    if (!v) return;
    const field = menu.field;
    if (!options[field].includes(v)) setAdded((a) => ({ ...a, [field]: [...a[field], v] }));
    pick(v);
  };

  const save = () => {
    const err = validateProduct(input);
    if (err) return Alert.alert('Periksa lagi', err);
    warnIfRejected(product ? updateProduct(bizId, product.id, input) : addProduct(bizId, input));
    onClose(); // langsung tutup: data lokal sudah tersimpan walau offline
  };

  const remove = () => {
    if (!product) return;
    Alert.alert(
      `Hapus "${product.name}"?`,
      'Produk hilang dari daftar. Riwayat penjualannya tetap ada.\n\nKalau hanya berhenti menjual, cukup matikan "Masih dijual".',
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

  const field = menu?.field;

  return (
    <Sheet
      visible={visible}
      title={product ? 'Ubah produk' : 'Tambah produk'}
      onClose={onClose}
      footer={<PillButton title={loss ? 'Simpan meski rugi' : product ? 'Simpan perubahan' : 'Simpan produk'} onPress={save} />}
    >
      <View ref={box} style={styles.flex} collapsable={false} onLayout={(e) => setBoxH(e.nativeEvent.layout.height)}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" onScrollBeginDrag={() => setMenu(null)}>
          <Card>
            <View style={styles.nameRow}>
              <Text style={font(500, 17)}>Nama</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={PLACEHOLDER[kind]}
                placeholderTextColor={colors.muted}
                maxLength={80}
                accessibilityLabel="Nama produk"
                style={[font(700, 17), styles.nameInput]}
              />
            </View>
            <Divider />
            <PickerRow ref={rows.type} label="Jenis" value={TYPE_LABEL[kind]} onPress={() => openMenu('type')} />
            <Divider />
            <PickerRow ref={rows.category} label="Kategori" value={category} onPress={() => openMenu('category')} />
            {withProvider ? (
              <>
                <Divider />
                <PickerRow
                  ref={rows.provider}
                  label="Provider"
                  value={provider}
                  placeholder="Pilih"
                  onPress={() => openMenu('provider')}
                />
              </>
            ) : null}
            <Divider />
            <PickerRow
              ref={rows.source}
              label="Sumber modal"
              value={source}
              placeholder="Pilih"
              onPress={() => openMenu('source')}
            />
          </Card>
          <Text style={styles.hint}>{TYPE_HINT[kind]}</Text>

          <Card>
            <FormRow label="Modal" hint={cost ? undefined : 'Boleh kosong, bisa diisi saat menjual'}>
              <MoneyInput value={cost} onChangeText={setCost} accessibilityLabel="Modal" />
            </FormRow>
            <Divider />
            <FormRow label="Harga jual">
              <MoneyInput value={price} onChangeText={setPrice} accessibilityLabel="Harga jual" />
            </FormRow>
            {goods ? (
              <>
                <Divider />
                <FormRow label="Stok">
                  <TextInput
                    value={stock}
                    onChangeText={setStock}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    selectTextOnFocus
                    accessibilityLabel="Stok"
                    style={[font(700, 18), styles.smallField]}
                  />
                </FormRow>
                <Divider />
                <FormRow label="Satuan" hint="Boleh kosong">
                  <TextInput
                    value={unit}
                    onChangeText={setUnit}
                    placeholder="pcs"
                    placeholderTextColor={colors.muted}
                    maxLength={20}
                    accessibilityLabel="Satuan"
                    style={[font(700, 18), styles.smallField]}
                  />
                </FormRow>
              </>
            ) : null}
          </Card>

          {margin !== null ? (
            <View style={[styles.margin, loss ? styles.marginLoss : styles.marginProfit]}>
              <View style={styles.marginHead}>
                <Text style={font(600, 15, loss ? LOSS : colors.profit)}>{loss ? 'Rugi per produk' : 'Untung per produk'}</Text>
                <Text style={font(800, 24, loss ? LOSS : colors.profit)}>{formatRupiah(Math.abs(margin))}</Text>
              </View>
              <Text style={font(500, 14, loss ? LOSS : colors.profit)}>
                {loss
                  ? 'Harga jual di bawah modal. Tetap bisa disimpan kalau memang disengaja.'
                  : product
                    ? 'Harga baru hanya berlaku untuk transaksi berikutnya.'
                    : 'Dihitung otomatis setiap kali produk ini terjual.'}
              </Text>
            </View>
          ) : null}

          {product ? (
            <>
              <Card style={styles.toggle}>
                <View style={styles.flex}>
                  <Text style={font(700, 17)}>Masih dijual</Text>
                  <Text style={font(500, 14, colors.muted)}>
                    Kalau dimatikan, produk hilang dari pilihan transaksi. Catatan lamanya tetap ada.
                  </Text>
                </View>
                <Switch
                  value={active}
                  onValueChange={setActive}
                  accessibilityLabel="Masih dijual"
                  trackColor={{ true: colors.profit, false: '#C9CED3' }}
                  thumbColor="#FFFFFF"
                />
              </Card>
              <Pressable onPress={remove} accessibilityRole="button" hitSlop={8} style={styles.remove}>
                <Text style={font(700, 15, colors.loss)}>Hapus produk</Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>

        {menu && field ? (
          <PickerMenu
            key={field}
            placement={placeMenu(menu.rowTop, menu.rowBottom, boxH, options[field].length, field !== 'type')}
            options={options[field]}
            value={{ type: kind, category, provider, source }[field]}
            labelOf={field === 'type' ? (v) => TYPE_LABEL[v as ProductType] : undefined}
            onPick={pick}
            onClose={() => setMenu(null)}
            addPlaceholder={
              field === 'type' ? undefined : { category: 'Kategori baru', provider: 'Provider baru', source: 'Sumber baru' }[field]
            }
            onAdd={field === 'type' ? undefined : add}
          />
        ) : null}
      </View>
    </Sheet>
  );
}

const LOSS = '#9B1C1C';

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 56 },
  nameInput: { flex: 1, textAlign: 'right', paddingVertical: 12 },
  hint: { ...font(500, 13, colors.muted), marginLeft: 18, marginTop: -6 },
  smallField: {
    width: 132,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.field,
    paddingHorizontal: 14,
    paddingVertical: 0,
    textAlign: 'right',
  },
  margin: { borderRadius: radius.card, padding: 18, gap: 4 },
  marginProfit: { backgroundColor: '#E3F6EC' },
  marginLoss: { backgroundColor: '#FDECEA' },
  marginHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18 },
  remove: { alignSelf: 'center', paddingVertical: 8 },
});
