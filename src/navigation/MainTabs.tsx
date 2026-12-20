import type { User } from '@react-native-firebase/auth';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, withTiming } from 'react-native-reanimated';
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
 * Masuk tab: memudar + geser sedikit dari arah tab yang diketuk (kanan → dari kanan). Pendek (±220 ms)
 * supaya terasa halus tanpa membuat kasir menunggu. "Kurangi animasi" di HP dihormati (ReduceMotion.System).
 */
const enterFrom = (dx: number) => () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateX: dx }] },
    animations: {
      opacity: withTiming(1, { duration: 200 }),
      transform: [{ translateX: withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }) }],
    },
  };
};

/**
 * Data yang dipakai banyak layar (produk, penjualan hari ini, keranjang, status sinkron)
 * dipegang di sini: satu listener untuk semua tab, dan keranjang tidak hilang saat pindah tab.
 */
export function MainTabs({ user, business, buildLabel }: { user: User; business: Business; buildLabel: string }) {
  const [tab, setTab] = useState<Tab>('sales');
  const [dir, setDir] = useState(0);
  const go = (t: Tab) => {
    setDir(Math.sign(TAB_ORDER.indexOf(t) - TAB_ORDER.indexOf(tab)));
    setTab(t);
  };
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
        onGoToProducts={() => {
          setPicking(false);
          go('products');
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      <Animated.View key={tab} entering={enterFrom(dir * 14)} style={styles.root}>
        {tab === 'sales' ? (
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
        ) : tab === 'products' ? (
          <ProductsScreen
            bizId={business.id}
            products={products}
            error={error}
            walletNames={(wallets ?? []).filter(isSource).map((w) => w.name)}
          />
        ) : tab === 'wallets' ? (
          <WalletsScreen
            bizId={business.id}
            uid={user.uid}
            isOwner={isOwner}
            wallets={wallets}
            error={walletError}
            sync={sync}
          />
        ) : tab === 'expenses' ? (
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
        )}
      </Animated.View>
      <TabBar<Tab>
        tabs={[
          { key: 'sales', label: 'Penjualan', icon: 'receipt-outline', iconOn: 'receipt' },
          { key: 'products', label: 'Produk', icon: 'cube-outline', iconOn: 'cube' },
          { key: 'wallets', label: 'Dompet', icon: 'wallet-outline', iconOn: 'wallet' },
          { key: 'expenses', label: 'Pengeluaran', icon: 'cash-outline', iconOn: 'cash' },
          { key: 'settings', label: 'Lainnya', icon: 'ellipsis-horizontal-circle-outline', iconOn: 'ellipsis-horizontal-circle' },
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
});
