import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState, type Dispatch } from 'react';
import { Alert, BackHandler, ScrollView, SectionList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card } from '../components/Card';
import { Chip, ChipRow } from '../components/Chip';
import { PickSectionTitle, SourcePicker } from '../components/SourcePicker';
import { PillButton } from '../components/PillButton';
import { Pressable } from '../components/Pressable';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { Stepper } from '../components/Stepper';
import { calcText, calcTotal, changeNotes, describe, heldTotal, payChips, waiting, type Calc, type CalcAction, type CalcKey, type Held } from '../lib/calculator';
import { cartCount, newProductLine } from '../lib/cart';
import { DEFAULT_CATEGORIES } from '../lib/categories';
import { dayKey } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import type { Product } from '../lib/products';
import { formatDay, formatTime } from '../lib/reports';
import { fixFilter, inSource, moveSource, NO_FILTER, pickSections, sourceChoices, usedCategories } from '../lib/search';
import { useEvent } from '../lib/useEvent';
import { colors, font, pressedBg, pressedScale, radius, type } from '../theme';

const KEYS: CalcKey[] = ['7', '8', '9', 'del', '4', '5', '6', 'clear', '1', '2', '3', '+', '0', '000'];
const SIDE: Partial<Record<CalcKey, string>> = { del: 'Hapus satu angka', clear: 'Kosongkan', '+': 'Tambah barang lain' };

type Props = {
  products: Product[] | null;
  calc: Calc;
  dispatch: Dispatch<CalcAction>;
  held: Held[];
  sourceOrder: string[];
  /** Ada = boleh mengatur urutan kartu sumber (pemilik). */
  onOrder?: (order: string[]) => void;
  /** Hitungan selesai: masuk "Belum dicatat" bila uangnya cukup, lalu kosong lagi. */
  onFinish: () => void;
  onRecord: (h: Held) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
};

/** Kembalian: pilih produk atau ketik harga, lalu uang pelanggan. Mencatatnya nanti, dari daftar "Belum dicatat". */
export function CalculatorScreen({ products, calc, dispatch, held, sourceOrder, onOrder, onFinish, onRecord, onRemove, onClose }: Props) {
  const [view, setView] = useState<'calc' | 'pick' | 'held'>('calc');
  const toCalc = () => setView('calc');
  const back = useEvent(() => {
    if (view !== 'calc') toCalc();
    else onClose();
    return true;
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back]);
  if (view === 'pick') return <PickView products={products ?? []} calc={calc} dispatch={dispatch} sourceOrder={sourceOrder} onOrder={onOrder} onDone={toCalc} />;
  if (view === 'held') return <HeldView held={held} onRecord={onRecord} onRemove={onRemove} onBack={toCalc} />;
  return <CalcView calc={calc} dispatch={dispatch} count={waiting(held)} onPick={() => setView('pick')} onHeld={() => setView('held')} onFinish={onFinish} onClose={onClose} />;
}

function CalcView({ calc, dispatch, count, onPick, onHeld, onFinish, onClose }: Pick<Props, 'calc' | 'dispatch' | 'onFinish' | 'onClose'> & { count: number; onPick: () => void; onHeld: () => void }) {
  const insets = useSafeAreaInsets();
  const short = useWindowDimensions().height < 780;
  const total = calcTotal(calc);
  const paid = Number(calc.paid || 0);
  const diff = paid - total;
  const ready = total > 0 && paid > 0;
  const notes = changeNotes(Math.max(0, diff));
  const shopping = calc.field === 'shop';
  // Uangnya belum diisi: ketukan ganda pada "Lanjut" tidak boleh menghapus hitungan.
  const blocked = shopping ? !total : !paid;
  return (
    <Screen
      title="Kembalian"
      onBack={onClose}
      nav={
        <Pressable onPress={onHeld} accessibilityRole="button" style={({ pressed }) => [styles.heldButton, pressed && [{ backgroundColor: colors.pressed }, pressedScale]]}>
          <Text style={font(700, 13)}>Belum dicatat</Text>
          <View style={[styles.count, !count && { backgroundColor: colors.field }]}>
            <Text style={font(800, 12)}>{count}</Text>
          </View>
        </Pressable>
      }
    >
      <ScrollView contentContainerStyle={styles.calc} showsVerticalScrollIndicator={false}>
        <Field label="Belanja" value={total} sub={calcText(calc)} on={shopping} onPress={() => dispatch({ type: 'field', field: 'shop' })} />
        <PillButton title={calc.cart.length ? `Pilih produk · ${cartCount(calc.cart)} barang` : '+ Pilih produk'} variant="success" onPress={onPick} style={styles.pick} />
        <Field label="Dibayar" value={paid} on={!shopping} onPress={() => dispatch({ type: 'field', field: 'paid' })} />
        <View style={styles.chips}>
          <Chip label="Pas" selected={ready && !diff} onPress={() => dispatch({ type: 'pay', value: total })} />
          {payChips(total).map((v) => (
            <Chip key={v} label={formatNumber(v)} selected={paid === v} onPress={() => dispatch({ type: 'pay', value: v })} />
          ))}
        </View>
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Text style={font(500, 13.5, colors.heroMuted)}>{ready && diff < 0 ? 'Uangnya kurang' : 'Kembalian'}</Text>
          <Text style={font(800, 32, !ready ? colors.heroMuted : diff < 0 ? '#FF8A80' : colors.mint)} numberOfLines={1} adjustsFontSizeToFit>
            {formatRupiah(ready ? Math.abs(diff) : 0)}
          </Text>
          <Text style={font(500, 13.5, colors.heroMuted)}>
            {!ready || diff < 0 ? ' ' : !diff ? 'Uang pas' : [notes.text, notes.rest ? `sisa ${notes.rest}` : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </ScrollView>
      <View style={[styles.pad, { paddingBottom: insets.bottom + 12 }]}>
        {KEYS.map((k) => {
          const side = SIDE[k];
          const bg = side ? '#E2E6E9' : colors.card;
          return (
            <Pressable
              key={k}
              onPress={() => dispatch({ type: 'key', key: k })}
              accessibilityRole="button"
              accessibilityLabel={side ?? k}
              style={({ pressed }) => [styles.key, short && styles.keyShort, { backgroundColor: bg }, pressed && [{ backgroundColor: side ? '#CDD3D7' : pressedBg(bg) }, pressedScale]]}
            >
              {k === 'del' ? <Ionicons name="backspace-outline" size={22} color={colors.ink} /> : <Text style={font(700, 20)}>{k === 'clear' ? 'C' : k}</Text>}
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => (shopping ? dispatch({ type: 'field', field: 'paid' }) : onFinish())}
          disabled={blocked}
          accessibilityRole="button"
          accessibilityState={{ disabled: blocked }}
          style={({ pressed }) => [styles.key, short && styles.keyShort, styles.next, { backgroundColor: pressed ? pressedBg(colors.mint) : colors.mint }, blocked && { opacity: 0.45 }]}
        >
          <Text style={font(700, 15.5)}>{shopping ? 'Lanjut' : 'Hitung baru'}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function Field({ label, value, sub, on, onPress }: { label: string; value: number; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label} ${formatRupiah(value)}`} style={[styles.field, on && styles.fieldOn]}>
      <Text style={font(500, 14.5, colors.muted)}>{label}</Text>
      <View style={styles.amount}>
        <Text style={font(800, 22, value ? colors.ink : colors.muted)} numberOfLines={1}>{formatNumber(value)}</Text>
        {sub ? <Text style={[type.caption, styles.right]} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

function PickView({ products, calc, dispatch, sourceOrder, onOrder, onDone }: Pick<Props, 'calc' | 'dispatch' | 'sourceOrder' | 'onOrder'> & { products: Product[]; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  // Sama dengan Catat transaksi: sumber modalnya dulu. '' = Lainnya.
  const [source, setSource] = useState<string | null>(null);
  const selling = useMemo(() => products.filter((p) => p.active !== false), [products]);
  const sources = useMemo(() => sourceChoices(selling, sourceOrder, DEFAULT_CATEGORIES), [selling, sourceOrder]);
  const list = useMemo(() => (source !== null ? selling.filter((p) => inSource(p, source)) : selling), [selling, source]);
  const asking = source === null && sources.length > 1 && !q.trim();
  const back = useEvent(() => {
    if (source === null) return onDone();
    setSource(null);
    setCategory(null);
    setQ('');
  });
  // Terdaftar sesudah milik layar induk, jadi dipanggil lebih dulu.
  useEffect(() => {
    if (source === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [source, back]);
  const cats = useMemo(() => usedCategories(list, DEFAULT_CATEGORIES), [list]);
  const sections = useMemo(() => pickSections(list, q, fixFilter(list, { ...NO_FILTER, category }), DEFAULT_CATEGORIES), [list, q, category]);
  const count = cartCount(calc.cart);
  return (
    <Screen title={source !== null ? (sources.find((s) => s.key === source)?.label ?? 'Produk') : 'Pilih produk'} onBack={back}>
      <SearchField value={q} onChangeText={setQ} placeholder="Cari produk" />
      {cats.length > 1 && !asking ? (
        <View style={styles.cats}>
          <ChipRow items={cats} value={category} onChange={setCategory} />
        </View>
      ) : null}
      {asking ? (
        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled">
          <SourcePicker choices={sources} onPick={setSource} onMove={onOrder ? (i, by) => onOrder(moveSource(sourceOrder, sources.map((s) => s.key), i, by)) : undefined} />
        </ScrollView>
      ) : (
      <SectionList
        sections={sections}
        keyExtractor={(p) => p.id}
        style={styles.scroll}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        // Jumlahnya di luar `sections`, jadi daftarnya harus diberi tahu.
        extraData={calc.cart}
        renderSectionHeader={({ section }) => <PickSectionTitle section={section} />}
        renderItem={({ item, index, section }) => {
          const qty = calc.cart.find((l) => l.productId === item.id)?.qty ?? 0;
          const set = (n: number) => dispatch({ type: 'qty', line: newProductLine(item.id, item), qty: n });
          return (
            <View style={[styles.row, index === 0 ? styles.top : styles.border, index === section.data.length - 1 && styles.bottom]}>
              <Pressable onPress={() => set(qty + 1)} accessibilityRole="button" accessibilityLabel={`${item.name}, ${formatRupiah(item.price)}${qty ? `, dipilih ${qty}` : ''}`} style={({ pressed }) => [styles.name, pressed && { backgroundColor: colors.pressed }]}>
                <Text style={[font(600, 15), styles.nameText]} numberOfLines={2}>{item.name}</Text>
                <Text style={type.caption} numberOfLines={1}>{[formatNumber(item.price), section.bySource || source !== null ? '' : item.source].filter(Boolean).join(' · ')}</Text>
              </Pressable>
              {qty ? <Stepper value={qty} min={0} onChange={set} name={item.name} /> : <RoundButton name="add" label={`Tambah ${item.name}`} bg={colors.mint} onPress={() => set(1)} />}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={font(700, 15)}>{list.length ? 'Produk tidak ditemukan' : 'Belum ada produk'}</Text>
            <Text style={[type.caption, styles.center]}>Harganya tetap bisa diketik langsung di Belanja.</Text>
          </View>
        }
      />
      )}
      <View style={[styles.done, { paddingBottom: insets.bottom + 12 }]}>
        <PillButton title={count ? `Selesai · ${count} barang · ${formatRupiah(calcTotal(calc))}` : 'Selesai'} onPress={onDone} />
      </View>
    </Screen>
  );
}

function HeldView({ held, onRecord, onRemove, onBack }: { held: Held[]; onRecord: (h: Held) => void; onRemove: (id: string) => void; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const today = dayKey();
  const ask = (h: Held) =>
    Alert.alert('Hapus dari daftar?', `${describe(h.cart, h.typed)} tidak akan dicatat sebagai penjualan. Hapus kalau pelanggan batal beli, atau sudah kamu catat sendiri.`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: () => onRemove(h.id) },
    ]);
  return (
    <Screen title="Belum dicatat" onBack={onBack}>
      <ScrollView contentContainerStyle={[styles.heldList, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={type.caption}>{held.length ? 'Belum masuk untung, stok, dan laci sebelum dicatat. Tanggal penjualannya mengikuti hari kamu mencatat.' : 'Kosong. Hitungan masuk ke sini setelah kamu menekan Hitung baru atau menutup kalkulator.'}</Text>
        {held.length ? (
          <Card>
            {held.map((h, i) => {
              const total = heldTotal(h);
              const day = dayKey(new Date(h.at));
              return (
                <View key={h.id} style={[styles.heldRow, i > 0 && styles.border]}>
                  <View style={styles.heldText}>
                    <Text style={[font(600, 14.5, h.done ? colors.faint : colors.ink), styles.nameText]}>{describe(h.cart, h.typed)}</Text>
                    <Text style={type.caption}>
                      {day === today ? '' : `${formatDay(day)}, `}
                      {formatTime(h.at)} · {formatNumber(total)}
                    </Text>
                    <Text style={type.caption}>Dibayar {formatNumber(h.paid)} · kembali {formatNumber(h.paid - total)}</Text>
                  </View>
                  {h.done ? (
                    <Text style={font(700, 13, colors.profit)}>Dicatat ✓</Text>
                  ) : (
                    <>
                      <Pressable onPress={() => onRecord(h)} accessibilityRole="button" style={({ pressed }) => [styles.record, pressed && [{ backgroundColor: pressedBg(colors.mint) }, pressedScale]]}>
                        <Text style={font(700, 14)}>Catat</Text>
                      </Pressable>
                      <Pressable onPress={() => ask(h)} accessibilityRole="button" accessibilityLabel="Hapus dari daftar" hitSlop={10} style={styles.trash}>
                        <Ionicons name="trash-outline" size={19} color={colors.muted} />
                      </Pressable>
                    </>
                  )}
                </View>
              );
            })}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  right: { textAlign: 'right' },
  center: { textAlign: 'center' },
  heldButton: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 22, backgroundColor: colors.card, paddingLeft: 16, paddingRight: 10 },
  count: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  calc: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  field: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, backgroundColor: colors.card, borderRadius: 24, borderWidth: 2, borderColor: colors.card, paddingHorizontal: 16, paddingVertical: 8 },
  fieldOn: { borderColor: colors.ink },
  amount: { flex: 1, alignItems: 'flex-end' },
  pick: { height: 46 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  result: { backgroundColor: colors.ink, borderRadius: radius.card, paddingHorizontal: 18, paddingVertical: 12 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 16, paddingTop: 4 },
  key: { flexGrow: 1, flexBasis: '22%', height: 52, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  keyShort: { height: 44 },
  next: { flexBasis: '47%' },
  cats: { paddingTop: 12 },
  // Jarak tetap di bawah pill: yang digulir tidak terpotong menempel di tepinya (Nuril 1 Jan).
  scroll: { flex: 1, marginTop: 10 },
  list: { paddingHorizontal: 16, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, paddingLeft: 16, paddingRight: 12, minHeight: 66 },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  name: { flex: 1, paddingVertical: 11, gap: 2 },
  nameText: { lineHeight: 20 },
  empty: { alignItems: 'center', gap: 6, paddingTop: 48, paddingHorizontal: 24 },
  done: { paddingHorizontal: 16, paddingTop: 10 },
  heldList: { paddingHorizontal: 16, paddingTop: 4, gap: 12 },
  heldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  heldText: { flex: 1, gap: 2 },
  record: { height: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  trash: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
});
