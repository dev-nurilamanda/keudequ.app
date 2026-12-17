import type { User } from '@react-native-firebase/auth';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TabBar } from '../components/TabBar';
import type { Business } from '../lib/business';
import { cartCount, cartReducer } from '../lib/cart';
import type { Sale } from '../lib/ledger';
import { useProducts } from '../lib/products';
import { useTodaySales } from '../lib/sales';
import { useSyncStatus } from '../lib/sync';
import { PickProductScreen } from '../screens/PickProductScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { ReportsScreen } from '../screens/ReportsScreen';
import { SaleDetailSheet } from '../screens/SaleDetailSheet';
import { SalesScreen } from '../screens/SalesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { colors } from '../theme';

type Tab = 'sales' | 'products' | 'reports' | 'settings';

/**
 * Data yang dipakai banyak layar (produk, penjualan hari ini, keranjang, status sinkron)
 * dipegang di sini: satu listener untuk semua tab, dan keranjang tidak hilang saat pindah tab.
 */
export function MainTabs({ user, business, buildLabel }: { user: User; business: Business; buildLabel: string }) {
  const [tab, setTab] = useState<Tab>('sales');
  const [picking, setPicking] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [cart, dispatch] = useReducer(cartReducer, []);
  const { products, error } = useProducts(business.id);
  const todaySales = useTodaySales(business.id);
  const sync = useSyncStatus(business.id);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = setTimeout(() => setToast(''), 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const productExists = (id: string) => !!products?.some((p) => p.id === id);
  // Ambil versi terbaru dari daftar (status batal/terkirim ikut berubah saat lembar terbuka).
  const detail: Sale | null = todaySales?.find((s) => s.id === detailId) ?? null;
  const closePick = useCallback(() => setPicking(false), []);

  if (picking) {
    return (
      <PickProductScreen
        bizId={business.id}
        uid={user.uid}
        products={products}
        accounts={business.paymentAccounts}
        cart={cart}
        dispatch={dispatch}
        onBack={closePick}
        onSaved={(msg) => {
          setPicking(false);
          setTab('sales');
          say(msg);
        }}
        onGoToProducts={() => {
          setPicking(false);
          setTab('products');
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.root}>
        {tab === 'sales' ? (
          <SalesScreen
            sales={todaySales}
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
          <ProductsScreen bizId={business.id} products={products} error={error} />
        ) : tab === 'reports' ? (
          <ReportsScreen bizId={business.id} todaySales={todaySales} accounts={business.paymentAccounts} sync={sync} />
        ) : (
          <SettingsScreen user={user} business={business} buildLabel={buildLabel} sync={sync} />
        )}
      </View>
      <TabBar<Tab>
        tabs={[
          { key: 'sales', label: 'Penjualan', icon: 'receipt-outline', iconOn: 'receipt' },
          { key: 'products', label: 'Produk', icon: 'cube-outline', iconOn: 'cube' },
          { key: 'reports', label: 'Laporan', icon: 'bar-chart-outline', iconOn: 'bar-chart' },
          { key: 'settings', label: 'Pengaturan', icon: 'settings-outline', iconOn: 'settings' },
        ]}
        active={tab}
        onChange={setTab}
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
