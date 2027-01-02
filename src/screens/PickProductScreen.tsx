import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { heldTotal, type Held } from '../lib/calculator';
import { isSource, uncutSources, type Wallet } from '../lib/wallets';
import { Alert, BackHandler, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetModal } from '../components/BottomSheet';
import { Card } from '../components/Card';
import { ChipRow } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { DayChoice } from '../components/DayChoice';
import { PickSectionTitle, SourcePicker } from '../components/SourcePicker';
import { ProductRow } from '../components/ProductRow';
import { RoundButton } from '../components/RoundButton';
import { SearchField } from '../components/SearchField';
import { cartCount, cartTotal, newProductLine, type Cart, type CartAction, type CartLine } from '../lib/cart';
import { formatNumber, formatRupiah } from '../lib/format';
import type { Payment, PaymentAccount } from '../lib/ledger';
import { dayKey } from '../lib/day';
import { formatShortDay, formatTime } from '../lib/reports';
import { useDayLock } from '../lib/walletStore';
import type { Product } from '../lib/products';
import { recordSale, type Down } from '../lib/sales';
import { DEFAULT_CATEGORIES } from '../lib/categories';
import { fixFilter, inSource, moveSource, sourceKey, NO_FILTER, pickSections, sourceChoices, usedCategories, type ProductFilter } from '../lib/search';
import type { AdminTariff, TrxKind } from '../lib/transfer';
import { colors, font, pressedBg, pressedScale, radius, type } from '../theme';
import { CheckoutPanel, EMPTY_CHECKOUT, type CheckoutDraft } from './CheckoutPanel';
import { FilterSheet } from './FilterSheet';
import { ItemPanel } from './ItemPanel';
import type { Replace } from './SaleDetailSheet';
import { ProductFormModal } from './ProductFormModal';
import { TransferScreen } from './TransferScreen';

type Props = {
  bizId: string;
  uid: string;
  products: Product[] | null;
  accounts: PaymentAccount[];
  /** Dompet untuk jurnal penjualan; null = belum dimuat. */
  wallets: Wallet[] | null;
  /** Tarif admin Transfer & Tarik tunai. */
  tariff: AdminTariff;
  /** Daftar diskon siap pakai (Pengaturan → Diskon). */
  discounts: number[];
  /** Urutan kartu sumber modal; onOrder ada = boleh mengaturnya (pemilik). */
  sourceOrder: string[];
  onOrder?: (order: string[]) => void;
  cart: Cart;
  dispatch: (a: CartAction) => void;
  /** Hitungan kalkulator yang sedang dicatat: uang pelanggan sudah terisi. */
  from?: Held;
  /** Mencatat pengganti penjualan yang dibatalkan: harinya boleh dipilih. */
  replace?: Replace;
  onBack: () => void;
  onSaved: (message: string, day: string) => void;
};

type SheetState = { kind: 'item'; productId: string } | { kind: 'checkout' } | null;

/** "Catat transaksi" (dulu "Pilih produk"): Transfer/Tarik tunai, cari, paling sering laku, lalu isi jumlah/modal/harga di lembar bawah; Pembayaran satu layar penuh. */
export function PickProductScreen(props: Props) {
  const { bizId, uid, products, accounts, wallets, tariff, discounts, sourceOrder, onOrder, cart, dispatch, from, replace, onBack, onSaved } = props;
  const today = dayKey();
  const oldDay = replace && replace.day < today ? replace.day : null;
  const lock = useDayLock(bizId, oldDay);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const day = oldDay && lock === 'open' ? (pickedDay ?? (replace?.late ? today : oldDay)) : today;
  const placed = { ...(day < today ? { day } : {}), ...(replace ? { replaces: replace.id } : {}) };
  const onDay = day < today ? ` di ${formatShortDay(day)}` : '';
  const dayChoice = oldDay ? (
    <DayChoice title="Penggantinya masuk ke hari apa?" day={oldDay} today={today} value={day} onChange={setPickedDay} lock={lock} hints={{ day: 'Hari transaksi yang dibatalkan', today: 'Dihitung sebagai penjualan hari ini' }} />
  ) : null;
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  // Kosong lagi setiap layar ini dibuka, supaya tidak ada produk yang terasa hilang.
  const [picked, setPicked] = useState<ProductFilter>(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  // Sumber modal ditanya dulu, dan ditanya lagi untuk barang berikutnya. '' = Lainnya.
  const [source, setSource] = useState<string | null>(null);
  const restart = useCallback(() => {
    setSource(null);
    setPicked(NO_FILTER);
    setQ('');
  }, []);
  const [sheet, setSheet] = useState<SheetState>(from && cart.length && !from.typed.length ? { kind: 'checkout' } : null);
  const closeSheet = useCallback(() => setSheet(null), []);
  // Uang dari kalkulator benar-benar sudah diterima, jadi tidak ikut kosong saat barangnya diubah.
  const paidFirst = from ? String(from.paid) : '';
  const [draft, setDraft] = useState<CheckoutDraft>({ ...EMPTY_CHECKOUT, paid: paidFirst });
  // Totalnya berubah → uang diterima diisi ulang supaya kembaliannya tidak salah; isian lain tetap.
  const upsert = (line: CartLine) => {
    dispatch({ type: 'upsert', line });
    setDraft((d) => ({ ...d, paid: paidFirst, restTo: undefined }));
  };
  const [trx, setTrx] = useState<TrxKind | null>(null);
  // Tambah produk cepat (Nuril 21 Des): null = tertutup; string = nama awal (teks pencarian).
  const [adding, setAdding] = useState<string | null>(null);

  // Kembali: dari daftar ke pilihan sumber, lalu menutup layar ini (bukan keluar aplikasi).
  const back = useCallback(() => (source !== null ? restart() : onBack()), [source, restart, onBack]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const all = products ?? [];
  // Produk yang dimatikan ("Masih dijual" = off) tidak ditawarkan di kasir.
  const selling = useMemo(() => all.filter((p) => p.active !== false), [all]);
  const sources = useMemo(() => sourceChoices(selling, sourceOrder, DEFAULT_CATEGORIES), [selling, sourceOrder]);
  const chosen = sources.find((s) => s.key === source);
  const list = useMemo(() => (source !== null ? selling.filter((p) => inSource(p, source)) : selling), [selling, source]);
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  // Pilihan yang tidak lagi punya produk (kategori diganti, produk terakhirnya dimatikan) lepas sendiri.
  const filter = useMemo(() => fixFilter(list, picked), [list, picked]);
  const sections = useMemo(() => pickSections(list, q, filter, DEFAULT_CATEGORIES), [list, q, filter]);
  // Kategori sudah terlihat di deretan chip, jadi tidak ikut dihitung.
  const extra = (['provider', 'source'] as const).filter((k) => filter[k]);

  // Mencari atau memakai filter langsung menampilkan daftar; di sana jenis dan kategorinya dipisah per bagian.
  const asking = source === null && sources.length > 1 && !q.trim() && !filter.category && !extra.length;

  const qtyOf = (id: string) => cart.find((l) => l.productId === id)?.qty;
  const byId = (id: string) => all.find((p) => p.id === id);
  const sheetProduct = sheet?.kind === 'item' ? byId(sheet.productId) : undefined;
  const total = cartTotal(cart);

  type PayInput = { payment: Payment; paid: number; note: string; discount: number; down?: Down };
  // Kembaliannya sudah telanjur diberikan menurut kalkulator: catatan yang berbeda membuat laci selisih.
  const check = (cartNow: Cart, input: PayInput) => {
    const now = cartTotal(cartNow) - input.discount;
    if (!from || now === heldTotal(from)) return save(cartNow, input);
    Alert.alert('Berbeda dengan kalkulator', `Di kalkulator belanjanya ${formatRupiah(heldTotal(from))}, di sini ${formatRupiah(now)}. Kalau kembaliannya sudah diberikan, laci akan selisih.`, [
      { text: 'Periksa lagi', style: 'cancel' },
      { text: 'Tetap simpan', onPress: () => save(cartNow, input) },
    ]);
  };
  // Modal digital wajib memotong dompet server; kalau tidak bisa, kasir diberi tahu dulu (tidak diblokir: pelanggan menunggu).
  const save = (cartNow: Cart, input: PayInput) => {
    const uncut = wallets ? uncutSources(cartNow, wallets) : [];
    if (wallets && !uncut.length) return record(cartNow, input);
    const names = uncut.filter(Boolean).join(', ');
    Alert.alert(
      'Modal tidak memotong saldo',
      !wallets
        ? 'Dompet belum dimuat, jadi penjualan ini tidak akan mengubah saldo mana pun.'
        : names
          ? `Dompet ${names} belum ada atau belum diizinkan jadi sumber modal. Buat dulu di tab Dompet (jenis Server) supaya saldonya terpotong.`
          : 'Sumber modal produk ini belum diisi. Isi dulu di tab Produk supaya saldonya terpotong.',
      [
        { text: 'Kembali', style: 'cancel' },
        { text: 'Tetap simpan', onPress: () => record(cartNow, input) },
      ],
    );
  };

  const record = (cartNow: Cart, { payment, paid, note, discount, down }: PayInput) => {
    const res = recordSale({
      ...placed,
      businessId: bizId,
      cashierUid: uid,
      cart: cartNow,
      payment,
      paid,
      note,
      discount,
      down,
      stockOf: (id) => byId(id)?.stock,
      productExists: (id) => !!byId(id),
      wallets,
    });
    res.synced.catch((e: Error) => Alert.alert('Server menolak penjualan', e.message));
    setSheet(null);
    dispatch({ type: 'clear' });
    setDraft(EMPTY_CHECKOUT);
    const minus = res.negativeStock.map((id) => byId(id)?.name).filter(Boolean);
    onSaved(
      `${formatRupiah(res.total)} tercatat${onDay}` +
        (down && payment.kind === 'debt' ? ` · ${payment.debtor.trim()} sisa ${formatRupiah(res.total - down.amount)}` : '') +
        (minus.length ? ` · stok ${minus.join(', ')} jadi minus` : ''),
      day,
    );
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <RoundButton name="chevron-back" label={source !== null ? 'Kembali ke sumber modal' : 'Kembali ke penjualan'} onPress={back} />
        <Text style={[type.navTitle, styles.title]} accessibilityRole="header">{source !== null ? (chosen?.label ?? 'Produk') : 'Catat transaksi'}</Text>
        <RoundButton name="add" label="Tambah produk" onPress={() => setAdding(q.trim())} />
      </View>
      {from ? (
        <Text style={[type.caption, styles.from]}>
          Dari kalkulator {formatTime(from.at)}: belanja {formatNumber(heldTotal(from))}, dibayar {formatNumber(from.paid)}
        </Text>
      ) : null}
      {replace ? (
        <Text style={[type.caption, styles.from]}>
          Pengganti {replace.title}, {formatRupiah(replace.total)}, {formatShortDay(replace.day)}
        </Text>
      ) : null}
      <View style={styles.search}>
        <SearchField value={q} onChangeText={setQ} placeholder="Cari produk" style={styles.searchField} />
        {list.length ? (
          <View>
            <RoundButton
              name="funnel-outline"
              label={extra.length ? `Filter, ${extra.length} aktif` : 'Filter'}
              onPress={() => setFiltering(true)}
              bg={extra.length ? colors.ink : colors.card}
              color={extra.length ? '#FFFFFF' : colors.ink}
            />
            {extra.length ? (
              <View style={styles.badge} pointerEvents="none">
                <Text style={font(800, 11.5)}>{extra.length}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* Jasa agen: bukan produk, punya halaman sendiri. Disembunyikan saat mencari supaya hasil lebih lega. */}
      {q.trim() || from || source !== null ? null : (
        <View style={styles.trxRow}>
          <TrxButton icon="arrow-up" label="Transfer" onPress={() => setTrx('transfer')} />
          <TrxButton icon="arrow-down" label="Tarik tunai" onPress={() => setTrx('withdraw')} />
        </View>
      )}
      {cats.length > 1 && !asking ? (
        <View style={styles.chips}>
          <ChipRow items={cats} value={filter.category} onChange={(category) => setPicked({ ...filter, category })} />
        </View>
      ) : null}
      {extra.length ? (
        <View style={styles.active}>
          {extra.map((k) => (
            <Pressable
              key={k}
              onPress={() => setPicked({ ...filter, [k]: null })}
              accessibilityRole="button"
              accessibilityLabel={`Lepas filter ${filter[k]}`}
              hitSlop={6}
              style={({ pressed }) => [styles.tag, pressed && pressedScale]}
            >
              <Text style={[font(700, 13, colors.profit), styles.tagText]} numberOfLines={1}>{filter[k]}</Text>
              <Ionicons name="close" size={15} color={colors.profit} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {asking ? (
        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled">
          <SourcePicker choices={sources} onPick={setSource} onMove={onOrder ? (i, by) => onOrder(moveSource(sourceOrder, sources.map((s) => s.key), i, by)) : undefined} />
        </ScrollView>
      ) : list.length === 0 ? (
        <View style={styles.pad}>
          <Card style={styles.empty}>
            <Text style={font(700, 15)}>Belum ada produk</Text>
            <Text style={type.caption}>Ketuk + untuk menambah produk tanpa pindah tab.</Text>
            <PillButton title="Tambah produk" onPress={() => setAdding(q.trim())} />
          </Card>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(p) => p.id}
          style={styles.scroll}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => <PickSectionTitle section={section} />}
          renderItem={({ item, index, section }) => (
            <View
              style={[
                { overflow: 'hidden' },
                index === 0 && styles.top,
                index === section.data.length - 1 && styles.bottom,
              ]}
            >
              <ProductRow
                product={item}
                first={index === 0}
                inCart={qtyOf(item.id)}
                bySource={section.bySource || source !== null}
                byCategory={!!section.kind}
                onPress={() => setSheet({ kind: 'item', productId: item.id })}
              />
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.notFound}>
              <Text style={font(700, 15)}>Produk tidak ditemukan</Text>
              <Text style={[type.caption, { textAlign: 'center' }]}>{extra.length || filter.category ? 'Pencarian ini hanya di dalam filter.' : 'Periksa ejaannya, atau tambahkan sekarang.'}</Text>
              {extra.length || filter.category ? <PillButton title="Hapus filter" variant="secondary" onPress={() => setPicked(NO_FILTER)} style={styles.addFound} /> : null}
              <PillButton title={`Tambah “${q.trim()}”`} onPress={() => setAdding(q.trim())} style={styles.addFound} />
            </View>
          }
        />
      )}

      {cart.length ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
          <PillButton
            title={`Bayar ${formatRupiah(total)} · ${cartCount(cart)} barang`}
            onPress={() => setSheet({ kind: 'checkout' })}
          />
        </View>
      ) : (
        <View style={{ height: insets.bottom }} />
      )}

      <TransferScreen
        kind={trx}
        bizId={bizId}
        uid={uid}
        wallets={wallets}
        tariff={tariff}
        discounts={discounts}
        dayChoice={dayChoice}
        placed={placed}
        onClose={() => setTrx(null)}
        onSaved={(msg) => {
          setTrx(null);
          onSaved(`${msg}${onDay && ` · masuk${onDay.slice(3)}`}`, day);
        }}
      />

      <ProductFormModal
        bizId={bizId}
        visible={adding !== null}
        product={null}
        allProducts={all}
        walletNames={(wallets ?? []).filter(isSource).map((w) => w.name)}
        initialName={adding ?? ''}
        onAdded={(id, p) => {
          // Langsung masuk keranjang (jumlah 1); pencarian & filter dikosongkan supaya produknya terlihat.
          upsert(newProductLine(id, p));
          restart();
          setSource(sourceKey(p));
        }}
        onClose={() => setAdding(null)}
      />

      <FilterSheet
        visible={filtering}
        products={list}
        value={filter}
        onApply={(f) => {
          setPicked(f);
          setFiltering(false);
        }}
        onClose={() => setFiltering(false)}
      />

      <SheetModal visible={sheet?.kind === 'item'} onClose={closeSheet}>
        {sheet?.kind === 'item' && sheetProduct ? (
          <ItemPanel
            key={sheetProduct.id}
            product={sheetProduct}
            line={cart.find((l) => l.productId === sheetProduct.id)}
            otherTotal={cartTotal(cart.filter((l) => l.productId !== sheetProduct.id))}
            onClose={() => setSheet(null)}
            onAdd={(line: CartLine) => {
              upsert(line);
              restart();
              setSheet(null);
            }}
            onPayNow={(line: CartLine) => {
              upsert(line);
              setSheet({ kind: 'checkout' });
            }}
            onRemove={() => {
              dispatch({ type: 'remove', productId: sheetProduct.id });
              setDraft((d) => (cart.length > 1 ? { ...d, paid: paidFirst, restTo: undefined } : { ...EMPTY_CHECKOUT, paid: paidFirst }));
              setSheet(cart.length > 1 ? { kind: 'checkout' } : null);
            }}
          />
        ) : null}
      </SheetModal>

      {sheet?.kind === 'checkout' && cart.length ? (
        <CheckoutPanel
          cart={cart}
          draft={draft}
          onDraft={setDraft}
          accounts={accounts}
          wallets={wallets}
          discounts={discounts}
          dayChoice={dayChoice}
          onClose={closeSheet}
          onEditLine={(productId) => (byId(productId) ? setSheet({ kind: 'item', productId }) : undefined)}
          onSave={(p) => check(cart, p)}
        />
      ) : null}
    </View>
  );
}

function TrxButton({ icon, label, onPress }: { icon: 'arrow-up' | 'arrow-down'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.trxButton, pressed && { backgroundColor: pressedBg(colors.card), ...pressedScale }]}
    >
      <Ionicons name={icon} size={19} color={colors.ink} />
      <Text style={font(700, 14.5)}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trxRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  chips: { paddingTop: 12 },
  from: { textAlign: 'center', paddingHorizontal: 16, paddingBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  searchField: { flex: 1, marginHorizontal: 0 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  active: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, borderRadius: 17, paddingHorizontal: 13, backgroundColor: '#D9F7E9', flexShrink: 1 },
  tagText: { flexShrink: 1 },
  trxButton: { flex: 1, height: 56, borderRadius: 28, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  title: { flex: 1, textAlign: 'center' },
  pad: { padding: 16 },
  empty: { padding: 20, gap: 10 },
  // Jarak tetap di bawah pill: yang digulir tidak terpotong menempel di tepinya (Nuril 1 Jan).
  scroll: { flex: 1, marginTop: 10 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  notFound: { alignItems: 'center', gap: 6, paddingTop: 48, paddingHorizontal: 24 },
  addFound: { alignSelf: 'stretch', marginTop: 10 },
  bottomBar: { paddingHorizontal: 16, paddingTop: 10 },
});
