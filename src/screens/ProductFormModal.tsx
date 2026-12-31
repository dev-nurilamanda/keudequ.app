import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Card, Divider } from '../components/Card';
import { FieldError, FormRow, MoneyInput, fieldError } from '../components/FormRow';
import { InfoLabel } from '../components/InfoTip';
import { PickSheet } from '../components/PickSheet';
import { PickerRow } from '../components/Picker';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import {
  DEFAULT_CATEGORY_FOR,
  DEFAULT_SOURCES,
  TYPE_LABEL,
  makerOf,
  makerOptions,
  makerText,
  marginOf,
  mergeCategories,
  mergeOptions,
  pickOrAdd,
} from '../lib/categories';
import { formatRupiah, parseQty, qtyText } from '../lib/format';
import { afterKeyboardHides } from '../lib/useKeyboardOpen';
import {
  addProduct,
  removeProduct,
  tracksStock,
  updateProduct,
  productErrors,
  type Product,
  type ProductField,
  type ProductInput,
  type ProductType,
} from '../lib/products';
import { findPlatform } from '../lib/platforms';
import { colors, font, radius } from '../theme';

/** Nama bank/e-wallet ditulis resmi; nama lain (Digipos, Grosir) apa adanya. */
const officialName = (s?: string) => (s ? (findPlatform(s)?.name ?? s) : s);

type Props = {
  bizId: string;
  visible: boolean;
  /** Produk yang diedit; null = tambah baru. */
  product: Product | null;
  /** Semua produk, untuk daftar kategori, provider & sumber yang pernah dipakai. */
  allProducts: Product[];
  /** Nama dompet (bukan tunai): sumber modal yang cocok dengan dompet ikut mengurangi saldonya saat terjual. */
  walletNames?: string[];
  /** Tambah baru: nama awal (teks pencarian di Catat transaksi). */
  initialName?: string;
  /** Tambah baru dari Catat transaksi: dipanggil dengan ID produk baru, untuk langsung masuk keranjang. */
  onAdded?: (id: string, p: ProductInput) => void;
  onClose: () => void;
};

const TYPES: ProductType[] = ['goods', 'digital', 'service'];

const PLACEHOLDER: Record<ProductType, string> = {
  goods: 'mis. Casing Redmi 13',
  digital: 'mis. Telkomsel 10rb',
  service: 'mis. Ganti LCD A15',
};

type Field = 'category' | 'provider' | 'source';

const TYPE_ICON: Record<ProductType, keyof typeof Ionicons.glyphMap> = {
  goods: 'cube-outline',
  digital: 'flash-outline',
  service: 'construct-outline',
};

const SHEET: Record<Field, { title: string; add: string }> = {
  category: { title: 'Pilih kategori', add: 'Kategori baru' },
  provider: { title: 'Pilih merek', add: 'Merek baru' },
  source: { title: 'Pilih sumber modal', add: 'Sumber baru' },
};

const warnIfRejected = (p: Promise<unknown>) =>
  p.catch((e: Error) => Alert.alert('Server menolak perubahan', e.message));

/** Tambah / ubah produk (desain Nuril): kartu pilihan, kartu harga, untung/rugi, "Masih dijual". */
export function ProductFormModal({ bizId, visible, product, allProducts, walletNames = [], initialName = '', onAdded, onClose }: Props) {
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
  const [added, setAdded] = useState<Record<Field, string[]>>({ category: [], provider: [], source: [] });
  // Tanda merah baru muncul sesudah Simpan ditekan, lalu hilang satu per satu saat diisi.
  const [tried, setTried] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const second = useRef(0);
  // Lembar pilih yang sedang terbuka.
  const [menu, setMenu] = useState<Field | null>(null);

  const maker = makerOf(kind, category);
  const options: Record<Field, string[]> = useMemo(
    () => ({
      category: mergeCategories([...allProducts.map((p) => p.category), ...added.category]),
      provider: maker ? makerOptions(maker, category, allProducts, added.provider) : [],
      // Nama bank/e-wallet lama ("Bank Syariah Indonesia") tampil dengan nama resmi, tidak dobel.
      source: mergeOptions([...walletNames, ...DEFAULT_SOURCES], [...allProducts.map((p) => officialName(p.source)), ...added.source]),
    }),
    [allProducts, added, walletNames, maker, category],
  );

  useEffect(() => {
    if (!visible) return;
    const t = product?.type ?? 'goods';
    setKind(t);
    setName(product?.name ?? initialName);
    setCategory(product?.category ?? DEFAULT_CATEGORY_FOR[t]);
    setProvider(product?.provider ?? '');
    setSource(officialName(product?.source) ?? '');
    setPrice(product ? String(product.price) : '');
    setCost(product?.cost !== undefined ? String(product.cost) : '');
    setStock(product?.stock !== undefined ? qtyText(product.stock) : '');
    setUnit(product?.unit ?? '');
    setActive(product?.active !== false);
    setAdded({ category: [], provider: [], source: [] });
    setMenu(null);
    setTried(false);
  }, [visible, product, initialName]);

  // Data lama yang sudah terisi tetap tampil walau kategorinya tidak memakainya.
  const withProvider = !!maker || !!provider.trim();
  const makerLabel = maker?.label ?? 'Provider';
  const goods = tracksStock({ type: kind });

  const input: ProductInput = {
    name,
    type: kind,
    category,
    provider: withProvider ? provider : undefined,
    price: Number(price || 0),
    cost: cost ? Number(cost) : undefined,
    source,
    stock: goods ? parseQty(stock) : undefined,
    unit: goods ? unit.trim() || 'pcs' : undefined,
    active,
  };
  const missing = productErrors(input);
  const errors: Partial<Record<ProductField, string>> = tried ? missing : {};
  const margin = price ? marginOf(input) : null;
  const loss = margin !== null && margin < 0;

  // Keyboard ditutup dulu, baru lembar dibuka: kalau bersamaan, lembar sempat sempit lalu melompat (video build #35).
  const openMenu = (field: Field) => afterKeyboardHides(() => setMenu(field));
  /** "Telkomsel" tidak ikut terbawa saat Voucher diganti Charger. */
  const regroup = (t: ProductType, c: string) => {
    const next = makerOf(t, c);
    if (next?.id === maker?.id && (next?.id !== 'other' || c === category)) return;
    setProvider('');
    setAdded((a) => ({ ...a, provider: [] }));
  };
  const pickType = (t: ProductType) => {
    // Kategori ikut menyesuaikan selama masih kategori bawaan jenis sebelumnya.
    const c = category === DEFAULT_CATEGORY_FOR[kind] ? DEFAULT_CATEGORY_FOR[t] : category;
    regroup(t, c);
    setCategory(c);
    setKind(t);
  };
  const pickCategory = (c: string) => {
    regroup(kind, c);
    setCategory(c);
  };
  const setters: Record<Field, (v: string) => void> = { category: pickCategory, provider: setProvider, source: setSource };
  const pick = (v: string) => {
    if (menu) setters[menu](v);
    setMenu(null);
  };
  const add = (typed: string) => {
    if (!menu) return;
    const v = pickOrAdd(options[menu], typed);
    if (!v) return;
    const field = menu;
    if (!options[field].includes(v)) setAdded((a) => ({ ...a, [field]: [...a[field], v] }));
    pick(v);
  };

  const save = () => {
    if (Object.keys(missing).length) {
      setTried(true);
      const top = missing.name || missing.category || missing.provider || missing.source;
      page.current?.scrollTo({ y: top ? 0 : second.current, animated: true });
      return;
    }
    if (product) warnIfRejected(updateProduct(bizId, product.id, input));
    else {
      const { id, saved } = addProduct(bizId, input);
      warnIfRejected(saved);
      onAdded?.(id, input);
    }
    onClose(); // langsung tutup: data lokal sudah tersimpan walau offline
  };

  const remove = () => {
    if (!product) return;
    Alert.alert(
      `Hapus "${product.name}"?`,
      'Riwayat penjualannya tetap ada. Kalau hanya berhenti menjual, matikan "Masih dijual".',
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

  return (
    <Sheet
      visible={visible}
      title={product ? 'Ubah produk' : 'Tambah produk'}
      onClose={menu ? () => setMenu(null) : onClose}
      overlay={
        menu ? (
          <PickSheet
            key={menu}
            title={menu === 'provider' ? `Pilih ${maker ? makerText(maker) : 'provider'}` : SHEET[menu].title}
            options={options[menu]}
            value={{ category, provider, source }[menu]}
            onPick={pick}
            onClose={() => setMenu(null)}
            addPlaceholder={menu === 'provider' ? `${makerLabel} baru` : SHEET[menu].add}
            onAdd={add}
          />
        ) : null
      }
      footer={<PillButton title={loss ? 'Simpan meski rugi' : product ? 'Simpan perubahan' : 'Simpan produk'} onPress={save} />}
    >
      <View style={styles.flex}>
        <ScrollView ref={page} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Card>
            <View style={styles.nameRow}>
              <Text style={font(500, 16)}>Nama</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={PLACEHOLDER[kind]}
                placeholderTextColor={errors.name ? colors.loss : colors.muted}
                maxLength={80}
                accessibilityLabel="Nama produk"
                style={[font(700, 16), styles.nameInput]}
              />
            </View>
            <FieldError text={errors.name} />
            <Divider />
            <View style={styles.typeBlock}>
              <InfoLabel
                label="Jenis"
                style={font(500, 16)}
                info="Barang: punya stok (casing, charger). Digital: pulsa, kuota, token, saldo e-wallet, tanpa stok. Jasa: servis, tanpa stok."
              />
              <View style={styles.typeWrap} accessibilityRole="radiogroup">
                {TYPES.map((t) => {
                  const on = t === kind;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => pickType(t)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={TYPE_LABEL[t]}
                      style={[styles.typeItem, on && styles.typeOn]}
                    >
                      <Ionicons name={TYPE_ICON[t]} size={20} color={on ? '#FFFFFF' : colors.muted} />
                      <Text style={font(600, 14, on ? '#FFFFFF' : colors.muted)}>{TYPE_LABEL[t]}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Divider />
            <PickerRow label="Kategori" value={category} error={errors.category} onPress={() => openMenu('category')} />
            <FieldError text={errors.category} />
            {withProvider ? (
              <>
                <Divider />
                <PickerRow
                  label={makerLabel}
                  value={provider}
                  placeholder={maker?.required === false ? 'Boleh kosong' : 'Pilih'}
                  error={errors.provider}
                  onPress={() => openMenu('provider')}
                />
                <FieldError text={errors.provider} />
              </>
            ) : null}
            <Divider />
            <PickerRow
              label="Sumber modal"
              value={source}
              placeholder={kind === 'service' && cost === '0' ? 'Tidak perlu' : 'Pilih'}
              error={errors.source}
              onPress={() => openMenu('source')}
            />
            <FieldError text={errors.source} />
          </Card>

          <View onLayout={(e) => (second.current = e.nativeEvent.layout.y)}>
            <Card>
              <FormRow label="Modal" info="Harga beli per produk. Memang tidak ada modalnya? Ketik 0. Bisa diubah kapan saja, juga saat menjual.">
                <MoneyInput value={cost} onChangeText={setCost} accessibilityLabel="Modal" error={!!errors.cost} />
              </FormRow>
              <FieldError text={errors.cost} />
              <Divider />
              <FormRow label="Harga jual">
                <MoneyInput value={price} onChangeText={setPrice} accessibilityLabel="Harga jual" error={!!errors.price} />
              </FormRow>
              <FieldError text={errors.price} />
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
                      style={[font(700, 18), styles.smallField, errors.stock ? fieldError : null]}
                    />
                  </FormRow>
                  <FieldError text={errors.stock} />
                  <Divider />
                  <FormRow label="Satuan">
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
          </View>

          {margin !== null ? (
            <View style={[styles.margin, loss ? styles.marginLoss : styles.marginProfit]}>
              <View style={styles.marginHead}>
                <Text style={font(600, 14, loss ? LOSS : colors.profit)}>{loss ? 'Rugi per produk' : 'Untung per produk'}</Text>
                <Text style={font(800, 24, loss ? LOSS : colors.profit)}>{formatRupiah(Math.abs(margin))}</Text>
              </View>
              {loss ? <Text style={font(500, 13, LOSS)}>Harga jual di bawah modal.</Text> : null}
            </View>
          ) : null}

          {product ? (
            <>
              <Card style={styles.toggle}>
                <View style={styles.flex}>
                  <InfoLabel
                    label="Masih dijual"
                    style={font(700, 16)}
                    info="Dimatikan: produk tidak muncul saat menjual. Riwayat penjualannya tetap ada."
                  />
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
                <Text style={font(700, 14, colors.loss)}>Hapus produk</Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>

      </View>
    </Sheet>
  );
}

const LOSS = '#9B1C1C';

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  typeBlock: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 10 },
  typeWrap: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: 26, padding: 4, gap: 4 },
  typeItem: { flex: 1, height: 56, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2 },
  typeOn: { backgroundColor: colors.ink },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 56 },
  nameInput: { flex: 1, textAlign: 'right', paddingVertical: 12 },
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
