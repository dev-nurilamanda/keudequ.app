import type { User } from '@react-native-firebase/auth';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { TabBar } from '../components/TabBar';
import type { Business } from '../lib/business';
import { cartCount, cartReducer } from '../lib/cart';
import type { PaymentAccount, Sale } from '../lib/ledger';
import { useProducts } from '../lib/products';
import { dayKey, useDaySales } from '../lib/sales';
import { useSyncStatus } from '../lib/sync';
import { createDefaultWallets, renameWallets, useExpenseJournal, useWallets } from '../lib/walletStore';
import { isSource, walletRenames } from '../lib/wallets';
import { ExpensePage } from '../screens/ExpenseScreens';
import { PickProductScreen } from '../screens/PickProductScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { SaleDetailSheet } from '../screens/SaleDetailSheet';
import { SalesScreen } from '../screens/SalesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { WalletsScreen } from '../screens/WalletsScreen';
import { colors } from '../theme';

type Tab = 'sales' | 'products' | 'wallets' | 'expenses' | 'settings';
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
export function MainTabs({ user, business, buildLabel }: { user: User; business: Business; buildLabel: string }) {
  const [tab, setTab] = useState<Tab>('sales');
  const [dir, setDir] = useState(1);
  // Tab yang sedang keluar selama animasi; null = tidak ada animasi.
  const [leaving, setLeaving] = useState<Tab | null>(null);
  const { width } = useWindowDimensions();
  const progress = useSharedValue(1);
  const [run, setRun] = useState(0);
  const go = (t: Tab) => {
    if (t === tab) return;
    progress.value = 0; // sebelum render: layar baru mulai di luar layar, tidak berkedip di tengah
    setDir(Math.sign(TAB_ORDER.indexOf(t) - TAB_ORDER.indexOf(tab)));
    setLeaving(tab);
    setTab(t);
    setRun((n) => n + 1);
  };
  useEffect(() => {
    if (!run) return;
    progress.value = withTiming(1, SLIDE, (done) => {
      if (done) runOnJS(setLeaving)(null);
    });
  }, [run, progress]);
  const inStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dir * width * (1 - progress.value) }],
  }));
  const outStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -dir * width * progress.value }],
  }));
  const [picking, setPicking] = useState(false);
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
  const setDay = (d: string) => setPicked(d >= today ? null : d);
  const todayData = useDaySales(business.id, today); // dipakai juga oleh Laporan
  const pastData = useDaySales(business.id, viewingToday ? null : day);
  const shown = viewingToday ? todayData : pastData;
  const sync = useSyncStatus(business.id);
  const { wallets, empty: noWallets, error: walletError } = useWallets(business.id);
  const isOwner = business.members[user.uid] === 'owner';
  const expenses = useExpenseJournal(business.id, tab === 'expenses');

  // Pertama kali: Laci tunai + akun pembayaran lama menjadi dompet (hanya pemilik, sekali).
  const seeded = useRef(false);
  useEffect(() => {
    if (!noWallets || !isOwner || seeded.current) return;
    seeded.current = true;
    createDefaultWallets(business.id, business.paymentAccounts).catch(() => {
      seeded.current = false;
    });
  }, [noWallets, isOwner, business.id, business.paymentAccounts]);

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
  // Label Laporan: semua dompet non-tunai (termasuk yang nonaktif) + akun lama.
  const reportAccounts: PaymentAccount[] = useMemo(() => {
    const ws = (wallets ?? []).filter((w) => w.kind !== 'cash').map((w) => ({ id: w.id, name: w.name }));
    return [...ws, ...business.paymentAccounts.filter((a) => !ws.some((w) => w.id === a.id))];
  }, [wallets, business.paymentAccounts]);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = setTimeout(() => setToast(''), 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const productExists = (id: string) => !!products?.some((p) => p.id === id);
  // Ambil versi terbaru dari daftar (status batal/terkirim ikut berubah saat lembar terbuka).
  const detail: Sale | null = shown.sales?.find((s) => s.id === detailId) ?? null;
  const closePick = useCallback(() => setPicking(false), []);

  const renderTab = (t: Tab) =>
    t === 'sales' ? (
      <SalesScreen
        day={day}
        today={today}
        onChangeDay={setDay}
        sales={shown.sales}
        error={shown.error}
        sync={sync}
        cartCount={cartCount(cart)}
        toast={toast}
        onStart={() => {
          setToast('');
          setPicking(true);
        }}
        onOpenSale={(s) => setDetailId(s.id)}
      />
    ) : t === 'products' ? (
      <ProductsScreen
        bizId={business.id}
        products={products}
        error={error}
        walletNames={(wallets ?? []).filter(isSource).map((w) => w.name)}
      />
    ) : t === 'wallets' ? (
      <WalletsScreen bizId={business.id} uid={user.uid} isOwner={isOwner} wallets={wallets} error={walletError} sync={sync} />
    ) : t === 'expenses' ? (
      <ExpensePage
        business={business}
        uid={user.uid}
        isOwner={isOwner}
        journals={expenses.journals}
        error={expenses.error}
        wallets={wallets ?? []}
      />
    ) : (
      <SettingsScreen
        user={user}
        business={business}
        buildLabel={buildLabel}
        sync={sync}
        todaySales={todayData.sales}
        reportAccounts={reportAccounts}
        onOpenDay={(d) => {
          setDay(d);
          go('sales');
        }}
      />
    );

  if (picking) {
    return (
      <PickProductScreen
        bizId={business.id}
        uid={user.uid}
        products={products}
        accounts={payAccounts}
        wallets={wallets}
        tariff={business.adminTariff}
        discounts={business.discounts}
        cart={cart}
        dispatch={dispatch}
        onBack={closePick}
        onSaved={(msg) => {
          setPicking(false);
          go('sales');
          setDay(today); // penjualan baru selalu tercatat hari ini
          say(msg);
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.stage}>
        {(leaving ? [leaving, tab] : [tab]).map((t) => (
          <Animated.View
            key={t}
            style={[styles.page, leaving && (t === tab ? inStyle : outStyle)]}
            pointerEvents={t === tab ? 'auto' : 'none'}
          >
            {renderTab(t)}
          </Animated.View>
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
          },
        ]}
        active={tab}
        onChange={go}
        onWhite={tab === 'sales'}
      />
      <SaleDetailSheet
        bizId={business.id}
        uid={user.uid}
        sale={detail}
        productExists={productExists}
        onClose={() => setDetailId(null)}
        onDone={(msg) => {
          setDetailId(null);
          say(msg);
        }}
      />
    </View>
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
