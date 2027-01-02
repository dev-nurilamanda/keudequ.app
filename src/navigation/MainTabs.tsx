import type { User } from '@react-native-firebase/auth';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Alert, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { TabBar } from '../components/TabBar';
import { setSourceOrder, type Business } from '../lib/business';
import { clearLive } from '../lib/live';
import { calcReducer, EMPTY_CALC, toHeld, waiting, type Held } from '../lib/calculator';
import { cartCount, cartReducer } from '../lib/cart';
import { useHeld } from '../lib/heldStore';
import type { PaymentAccount, Sale } from '../lib/ledger';
import { asBooked } from '../lib/closing';
import { openBons, paidBonIds, settlementsOn } from '../lib/bon';
import { useNotes } from '../lib/noteStore';
import { useBonReminder, useNoteReminder } from '../lib/reminder';
import { useProducts } from '../lib/products';
import { dayKey, useDaySales, useDebtSales } from '../lib/sales';
import { useEvent } from '../lib/useEvent';
import { useSyncStatus } from '../lib/sync';
import { createDefaultWallets, renameWallets, saveCodes, useExpenseJournal, useMonthJournals, useSettlements, useWallets } from '../lib/walletStore';
import { isSource, walletRenames, type Wallet } from '../lib/wallets';
import { CalculatorScreen } from '../screens/CalculatorScreen';
import { ExpensePage } from '../screens/ExpenseScreens';
import { PickProductScreen } from '../screens/PickProductScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { SaleDetailSheet, type Replace } from '../screens/SaleDetailSheet';
import { SalesScreen } from '../screens/SalesScreen';
import { SettleFlow } from '../screens/SettleFlow';
import { SettingsScreen } from '../screens/SettingsScreen';
import { WalletsScreen } from '../screens/WalletsScreen';
import { colors } from '../theme';
import { Ahead } from './Ahead';
import { HideTabBar, TabActive } from './tabActive';

type Tab = 'sales' | 'products' | 'wallets' | 'expenses' | 'settings';
const NO_WALLETS: Wallet[] = [];
const TAB_ORDER: Tab[] = ['sales', 'products', 'wallets', 'expenses', 'settings'];

/**
 * Pindah tab = slide penuh (Nuril 21 Des, draf video X): layar lama keluar ke samping, layar baru masuk
 * dari arah tab yang diketuk. Kedua layar tetap ter-mount selama animasi (tidak di-mount ulang) dan
 * animasinya di UI thread, jadi halus. "Kurangi animasi" di HP dihormati (ReduceMotion.System).
 */
const SLIDE = {
  duration: 320,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
};

/**
 * Data yang dipakai banyak layar (produk, penjualan hari ini, keranjang, status sinkron)
 * dipegang di sini: satu listener untuk semua tab, dan keranjang tidak hilang saat pindah tab.
 */
export function MainTabs({ user, business, onReady }: { user: User; business: Business; /** Penjualan hari ini sudah tampil: layar pembuka boleh menyingkir. */ onReady?: () => void }) {
  const [tab, setTab] = useState<Tab>('sales');
  // Tab yang pernah dibuka tetap ter-mount (hanya digeser): pindah tab tidak membangun layar dari nol,
  // jadi slide tidak tersendat di tengah (video 42330: satu frame beku di tengah slide).
  const [visited, setVisited] = useState<Tab[]>(['sales']);
  const { width } = useWindowDimensions();
  // Posisi semua tab dihitung di UI thread dari nilai-nilai ini saja (tanpa state React).
  const progress = useSharedValue(1);
  const fromIdx = useSharedValue(0);
  const toIdx = useSharedValue(0);
  const dir = useSharedValue(1);
  const [run, setRun] = useState(0);
  // Tab yang sedang membuka halaman dalam: menunya ditutup.
  const [inSub, setInSub] = useState<Partial<Record<Tab, boolean>>>({});
  const onSub = useCallback((t: Tab, on: boolean) => setInSub((s) => ({ ...s, [t]: on })), []);
  const go = useEvent((t: Tab) => {
    if (t === tab) return;
    const a = TAB_ORDER.indexOf(tab);
    const b = TAB_ORDER.indexOf(t);
    fromIdx.value = a;
    toIdx.value = b;
    dir.value = Math.sign(b - a);
    progress.value = 0; // layar tujuan menunggu di luar layar sampai animasi mulai
    setVisited((v) => (v.includes(t) ? v : [...v, t]));
    setTab(t);
    setRun((n) => n + 1);
  });
  // Mulai setelah render (layar tujuan pasti sudah ada, termasuk saat pertama kali dibuka).
  useEffect(() => {
    if (run) progress.value = withTiming(1, SLIDE);
  }, [run, progress]);
  const [picking, setPicking] = useState(false);
  // Kalkulator kembalian: hitungan yang belum selesai tetap ada saat ditutup.
  const [calculating, setCalculating] = useState(false);
  const [calc, calcDispatch] = useReducer(calcReducer, EMPTY_CALC);
  const held = useHeld(business.id);
  const [recording, setRecording] = useState<Held | null>(null);
  // Mencatat pengganti penjualan yang dibatalkan.
  const [replacing, setReplacing] = useState<Replace | null>(null);
  const [walletRequest, setWalletRequest] = useState<{ id: string } | null>(null);
  const [settling, setSettling] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [cart, dispatch] = useReducer(cartReducer, []);
  const { products, error } = useProducts(business.id);
  const today = dayKey();
  // Hari yang dilihat di tab Penjualan (‹ ›, atau ketuk baris hari di Laporan).
  // null = "hari ini" yang selalu mengikuti tanggal HP (aplikasi terbuka lewat tengah malam tetap benar).
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && picked < today ? picked : today;
  const viewingToday = day === today;
  const setDay = useEvent((d: string) => setPicked(d >= today ? null : d));
  const todayData = useDaySales(business.id, today); // dipakai juga oleh Laporan
  const loaded = !!todayData.sales || !!todayData.error;
  useEffect(() => {
    if (loaded) onReady?.();
  }, [loaded, onReady]);
  const pastData = useDaySales(business.id, viewingToday ? null : day);
  // Batal yang masuk hari lain tidak mengubah hari ini-nya. Jurnalnya hanya dimuat bila ada yang pernah dibatalkan.
  const month = day.slice(0, 7);
  const toggled = !viewingToday && !!pastData.sales?.some((s) => s.toggledOn);
  const monthJournals = useMonthJournals(business.id, toggled ? month : null);
  const pastSales = pastData.sales;
  const bookedPast = useMemo(
    () => (toggled && pastSales ? monthJournals.journals && asBooked(month, pastSales, monthJournals.journals) : pastSales),
    [toggled, pastSales, monthJournals.journals, month],
  );
  const shown = viewingToday ? todayData : { sales: bookedPast ? pastSales : null, error: pastData.error ?? (toggled ? monthJournals.error : null) };
  // Bon & pelunasan: daftar Penjualan (kartu pelunasan) dan lembar Pelunasan.
  const debts = useDebtSales(business.id);
  const settlements = useSettlements(business.id);
  const settled = useMemo(() => settlementsOn(day, debts.sales ?? [], debts.sales ? (settlements.journals ?? []) : []), [day, debts.sales, settlements.journals]);
  const paidBons = useMemo(() => paidBonIds(debts.sales ?? [], debts.sales ? (settlements.journals ?? []) : []), [debts.sales, settlements.journals]);
  const owing = useMemo(() => (debts.sales && settlements.journals ? openBons(debts.sales, settlements.journals).length > 0 : null), [debts.sales, settlements.journals]);
  useBonReminder(owing, () => setSettling(true));
  const sync = useSyncStatus(business.id, today);
  const { wallets, empty: noWallets, uncoded, error: walletError } = useWallets(business.id);
  const isOwner = business.members[user.uid] === 'owner';
  // Pengingat: lencana di Lainnya + notifikasi pada tanggal berakhir (hanya pemilik).
  const notes = useNotes(business.id, 'open', isOwner);
  const [notesRequest, setNotesRequest] = useState<object | null>(null);
  useNoteReminder(notes.notes, () => {
    setPicking(false);
    setCalculating(false);
    setRecording(null);
    setReplacing(null);
    setSettling(false);
    setDetailId(null);
    setNotesRequest({});
    go('settings');
  });
  const expenses = useExpenseJournal(business.id, visited.includes('expenses'));
  useEffect(() => clearLive, []);

  // Pertama kali: Laci tunai + akun pembayaran lama menjadi dompet (hanya pemilik, sekali).
  const seeded = useRef(false);
  useEffect(() => {
    if (!noWallets || !isOwner || seeded.current) return;
    seeded.current = true;
    createDefaultWallets(business.id, business.paymentAccounts).catch(() => {
      seeded.current = false;
    });
  }, [noWallets, isOwner, business.id, business.paymentAccounts]);

  // Nomor akun dompet lama disimpan sekali (pemilik). Ditolak server = tidak diulang terus untuk dompet yang sama.
  const codedFor = useRef('');
  useEffect(() => {
    const ids = uncoded.map((w) => w.id).join();
    if (!ids || !isOwner || codedFor.current === ids) return;
    codedFor.current = ids;
    saveCodes(business.id, uncoded).catch(() => {});
  }, [uncoded, isOwner, business.id]);

  // Nama dompet bank/e-wallet diserasikan ke daftar resmi ("Dana" → "DANA"), sekali per buka aplikasi (pemilik).
  const renamed = useRef(false);
  useEffect(() => {
    if (!wallets || !isOwner || renamed.current) return;
    const list = walletRenames(wallets);
    renamed.current = true;
    if (list.length) renameWallets(business.id, list).catch(() => (renamed.current = false));
  }, [wallets, isOwner, business.id]);

  // Cara bayar saat menjual = dompet "Bisa untuk bayar pelanggan" (satu daftar, diatur di tab Dompet).
  const payAccounts: PaymentAccount[] = useMemo(
    () =>
      wallets && wallets.length
        ? wallets.filter((w) => w.active && w.payable && w.kind !== 'cash').map((w) => ({ id: w.id, name: w.name }))
        : business.paymentAccounts,
    [wallets, business.paymentAccounts],
  );

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = setTimeout(() => setToast(''), 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const productExists = useCallback((id: string) => !!products?.some((p) => p.id === id), [products]);
  // Ambil versi terbaru dari daftar (status batal/terkirim ikut berubah saat lembar terbuka).
  const detail: Sale | null = (shown.sales?.find((s) => s.id === detailId) ?? debts.sales?.find((s) => s.id === detailId)) ?? null;
  const closePick = useCallback(() => setPicking(false), []);

  // Layar tab memakai memo: pindah tab hanya menghitung yang datanya berubah. Jadi semua yang dikirim ke bawah
  // harus tetap sama selama isinya sama (tanpa fungsi/daftar baru tiap kali menggambar).
  const walletName = useCallback((id: string) => wallets?.find((w) => w.id === id)?.name ?? 'Dompet terhapus', [wallets]);
  const walletNames = useMemo(() => (wallets ?? NO_WALLETS).filter(isSource).map((w) => w.name), [wallets]);
  const startPicking = useCallback(() => {
    setToast('');
    setPicking(true);
  }, []);
  const openCalc = useCallback(() => {
    setToast('');
    setCalculating(true);
  }, []);
  const finishCalc = () => {
    const at = Date.now();
    const done = toHeld(calc, `h${at}`, at);
    if (done) held.add(done);
    calcDispatch({ type: 'reset' });
  };
  const closeCalc = () => {
    if (toHeld(calc, '', 0)) finishCalc();
    setCalculating(false);
  };
  const startReplacing = useEvent((r: Replace) => {
    setToast('');
    setReplacing(r);
  });
  const closeReplacing = useCallback(() => setReplacing(null), []);
  const closeRecording = useCallback(() => setRecording(null), []);
  const startSettling = useCallback(() => {
    setToast('');
    setSettling(true);
  }, []);
  const openSettling = useCallback(() => setSettling(true), []);
  const openDay = useEvent((d: string) => {
    setDay(d);
    go('sales');
  });
  const openWallet = useEvent((id: string) => {
    setWalletRequest({ id });
    go('wallets');
  });

  const onOrder = isOwner ? (order: string[]) => void setSourceOrder(business.id, order).catch((e: Error) => Alert.alert('Urutan gagal disimpan', e.message)) : undefined;
  const selling = {
    bizId: business.id,
    uid: user.uid,
    products,
    accounts: payAccounts,
    wallets,
    tariff: business.adminTariff,
    discounts: business.discounts,
    sourceOrder: business.sourceOrder,
    onOrder,
  };
  const saved = (msg: string, on: string) => {
    go('sales');
    setDay(on); // tampilkan hari tempat penjualannya masuk
    say(msg);
  };

  const renderTab = (t: Tab) =>
    t === 'sales' ? (
      <SalesScreen
        day={day}
        today={today}
        onChangeDay={setDay}
        sales={shown.sales}
        booked={viewingToday ? todayData.sales : bookedPast}
        settled={settled}
        paidBons={paidBons}
        walletName={walletName}
        error={shown.error}
        sync={sync}
        cartCount={cartCount(cart)}
        toast={toast}
        onStart={startPicking}
        onSettle={startSettling}
        onCalc={openCalc}
        held={waiting(held.list)}
        onOpenSale={setDetailId}
      />
    ) : t === 'products' ? (
      <ProductsScreen
        bizId={business.id}
        products={products}
        sourceOrder={business.sourceOrder}
        error={error}
        walletNames={walletNames}
      />
    ) : t === 'wallets' ? (
      <WalletsScreen bizId={business.id} uid={user.uid} isOwner={isOwner} wallets={wallets} error={walletError} sync={sync} request={walletRequest} today={today} shareRule={business.profitShare} />
    ) : t === 'expenses' ? (
      <ExpensePage
        business={business}
        uid={user.uid}
        isOwner={isOwner}
        journals={expenses.journals}
        error={expenses.error}
        wallets={wallets ?? NO_WALLETS}
        today={today}
      />
    ) : (
      <SettingsScreen
        user={user}
        business={business}
        sync={sync}
        todaySales={todayData.sales}
        wallets={wallets}
        products={products}
        productExists={productExists}
        onReplace={startReplacing}
        onOpenDay={openDay}
        onOpenWallet={openWallet}
        onSettle={openSettling}
        notes={notes}
        notesRequest={notesRequest}
      />
    );

  return (
    <View style={styles.root}>
      {/* Penjualan berkepala hitam: jam & baterai HP harus putih di sana. */}
      {loaded ? <Ahead bizId={business.id} isOwner={isOwner} today={today} wallets={wallets ?? NO_WALLETS} /> : null}
      <StatusBar style={tab === 'sales' && !picking && !calculating && !replacing ? 'light' : 'dark'} />
      <View style={styles.stage}>
        {visited.map((t) => (
          <TabPage
            key={t}
            tab={t}
            onSub={onSub}
            index={TAB_ORDER.indexOf(t)}
            active={t === tab}
            width={width}
            progress={progress}
            fromIdx={fromIdx}
            toIdx={toIdx}
            dir={dir}
          >
            {renderTab(t)}
          </TabPage>
        ))}
      </View>
      <TabBar<Tab>
        tabs={[
          {
            key: 'sales',
            label: 'Penjualan',
            icon: 'receipt-outline',
            iconOn: 'receipt',
          },
          {
            key: 'products',
            label: 'Produk',
            icon: 'cube-outline',
            iconOn: 'cube',
          },
          {
            key: 'wallets',
            label: 'Dompet',
            icon: 'wallet-outline',
            iconOn: 'wallet',
          },
          {
            key: 'expenses',
            label: 'Pengeluaran',
            icon: 'bag-handle-outline',
            iconOn: 'bag-handle',
          },
          {
            key: 'settings',
            label: 'Lainnya',
            icon: 'ellipsis-horizontal-circle-outline',
            iconOn: 'ellipsis-horizontal-circle',
            badge: notes.notes?.length,
          },
        ]}
        active={tab}
        onChange={go}
        onWhite={tab === 'sales'}
        hidden={!!inSub[tab]}
      />
      <SaleDetailSheet
        bizId={business.id}
        uid={user.uid}
        sale={detail}
        productExists={productExists}
        onClose={() => setDetailId(null)}
        onReplace={startReplacing}
        onDone={(msg) => {
          setDetailId(null);
          say(msg);
        }}
      />
      <SettleFlow
        visible={settling}
        bizId={business.id}
        uid={user.uid}
        wallets={wallets ?? []}
        debts={debts}
        settlements={settlements}
        productExists={productExists}
        onClose={() => setSettling(false)}
        onReplace={(r) => {
          setSettling(false);
          startReplacing(r);
        }}
        onDone={(msg) => {
          setSettling(false);
          say(msg);
        }}
      />
      {/* Catat transaksi menutupi tab (bukan menggantikannya), supaya tab tidak dibangun ulang sesudahnya. */}
      {picking ? (
        <View style={StyleSheet.absoluteFill}>
          <PickProductScreen
            {...selling}
            cart={cart}
            dispatch={dispatch}
            onBack={closePick}
            onSaved={(msg, on) => {
              setPicking(false);
              saved(msg, on);
            }}
          />
        </View>
      ) : null}
      {calculating ? (
        <View style={StyleSheet.absoluteFill}>
          <CalculatorScreen
            products={products}
            calc={calc}
            dispatch={calcDispatch}
            held={held.list}
            sourceOrder={business.sourceOrder}
            onOrder={onOrder}
            onFinish={finishCalc}
            onRecord={setRecording}
            onRemove={held.remove}
            onClose={closeCalc}
          />
        </View>
      ) : null}
      {recording ? (
        <View style={StyleSheet.absoluteFill}>
          <OwnCartSale
            key={recording.id}
            {...selling}
            from={recording}
            onBack={closeRecording}
            onSaved={(msg, on) => {
              held.done(recording.id);
              setRecording(null);
              setCalculating(false);
              saved(msg, on);
            }}
          />
        </View>
      ) : null}
      {replacing ? (
        <View style={StyleSheet.absoluteFill}>
          <OwnCartSale
            key={replacing.id}
            {...selling}
            replace={replacing}
            onBack={closeReplacing}
            onSaved={(msg, on) => {
              setReplacing(null);
              saved(msg, on);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Mencatat hitungan kalkulator atau pengganti yang batal: keranjangnya sendiri, jadi "Lanjutkan (2 barang)" yang belum disimpan tidak tertimpa. */
function OwnCartSale(props: Omit<ComponentProps<typeof PickProductScreen>, 'cart' | 'dispatch'>) {
  const [cart, dispatch] = useReducer(cartReducer, props.from?.cart ?? []);
  return <PickProductScreen {...props} cart={cart} dispatch={dispatch} />;
}

/** Satu tab: posisinya dihitung di UI thread. Tab yang tidak terlibat menunggu di luar layar. */
function TabPage({
  tab,
  onSub,
  index,
  active,
  width,
  progress,
  fromIdx,
  toIdx,
  dir,
  children,
}: {
  tab: Tab;
  onSub: (tab: Tab, on: boolean) => void;
  index: number;
  active: boolean;
  width: number;
  progress: SharedValue<number>;
  fromIdx: SharedValue<number>;
  toIdx: SharedValue<number>;
  dir: SharedValue<number>;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    let x = 2 * width;
    if (index === toIdx.value) x = dir.value * width * (1 - p);
    else if (index === fromIdx.value && p < 1) x = -dir.value * width * p;
    return { transform: [{ translateX: x }] };
  });
  const hide = useCallback((on: boolean) => onSub(tab, on), [onSub, tab]);
  return (
    <Animated.View
      style={[styles.page, style]}
      pointerEvents={active ? 'auto' : 'none'}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      <HideTabBar.Provider value={hide}>
        <TabActive.Provider value={active}>{children}</TabActive.Provider>
      </HideTabBar.Provider>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  stage: { flex: 1, overflow: 'hidden' },
  page: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
  },
});
