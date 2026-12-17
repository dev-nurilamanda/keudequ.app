import type { User } from '@react-native-firebase/auth';
import { useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { SyncBadge } from '../components/SyncBadge';
import { TabBar } from '../components/TabBar';
import type { Business } from '../lib/business';
import { cartCount, cartReducer } from '../lib/cart';
import { useProducts } from '../lib/products';
import { useTodaySales } from '../lib/sales';
import { useSyncStatus } from '../lib/sync';
import { AccountSheet } from '../screens/AccountSheet';
import { CashierScreen } from '../screens/CashierScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { ReportsScreen } from '../screens/ReportsScreen';
import { colors } from '../theme';

type Tab = 'home' | 'cashier' | 'products' | 'reports';

/**
 * Data yang dipakai banyak tab (produk, penjualan hari ini, keranjang, status sinkron)
 * dipegang di sini: satu listener untuk semua tab, dan keranjang tidak hilang saat pindah tab.
 */
export function MainTabs({ user, business, buildLabel }: { user: User; business: Business; buildLabel: string }) {
  const [tab, setTab] = useState<Tab>('home');
  const [accountOpen, setAccountOpen] = useState(false);
  const [cart, dispatch] = useReducer(cartReducer, []);
  const { products, error } = useProducts(business.id);
  const todaySales = useTodaySales(business.id);
  const sync = useSyncStatus(business.id);

  const headerRight = (
    <>
      <SyncBadge status={sync} />
      <Avatar name={user.displayName} photoURL={user.photoURL} onPress={() => setAccountOpen(true)} />
    </>
  );

  return (
    <View style={styles.root}>
      <View style={styles.root}>
        {tab === 'home' ? (
          <HomeScreen
            businessName={business.name}
            products={products}
            todaySales={todaySales}
            headerRight={headerRight}
            onSell={() => setTab('cashier')}
            onOpenProducts={() => setTab('products')}
            onOpenReports={() => setTab('reports')}
          />
        ) : tab === 'cashier' ? (
          <CashierScreen
            bizId={business.id}
            uid={user.uid}
            products={products}
            cart={cart}
            dispatch={dispatch}
            headerRight={headerRight}
            onGoToProducts={() => setTab('products')}
          />
        ) : tab === 'products' ? (
          <ProductsScreen bizId={business.id} products={products} error={error} headerRight={headerRight} />
        ) : (
          <ReportsScreen bizId={business.id} todaySales={todaySales} headerRight={headerRight} />
        )}
      </View>
      <TabBar<Tab>
        tabs={[
          { key: 'home', label: 'Beranda', icon: 'home-outline', iconOn: 'home' },
          { key: 'cashier', label: 'Kasir', icon: 'cart-outline', iconOn: 'cart', badge: cartCount(cart) },
          { key: 'products', label: 'Produk', icon: 'cube-outline', iconOn: 'cube' },
          { key: 'reports', label: 'Laporan', icon: 'bar-chart-outline', iconOn: 'bar-chart' },
        ]}
        active={tab}
        onChange={setTab}
      />
      <AccountSheet
        visible={accountOpen}
        user={user}
        business={business}
        buildLabel={buildLabel}
        pendingCount={sync.state === 'pending' ? sync.count : 0}
        onClose={() => setAccountOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
