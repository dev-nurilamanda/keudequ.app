import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { User } from '@react-native-firebase/auth';
import { GlassCard } from './src/components/GlassCard';
import { PillButton } from './src/components/PillButton';
import { TabBar } from './src/components/TabBar';
import { useBusiness, type Business } from './src/lib/business';
import { signInWithGoogle, signOut, subscribeAuth } from './src/lib/firebase';
import { CreateBusinessScreen } from './src/screens/CreateBusinessScreen';
import { ProductsScreen } from './src/screens/ProductsScreen';
import { colors, spacing, typography } from './src/theme';
import appConfig from './app.json';

/** Mis. "v1.0.0 · 7316ac7" — cocokkan dengan commit di GitHub Actions. */
const BUILD_LABEL = `v${appConfig.expo.version} · ${process.env.EXPO_PUBLIC_BUILD_ID ?? 'dev'}`;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(
    () =>
      subscribeAuth((u) => {
        setUser(u);
        setReady(true);
      }),
    [],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      {!ready ? (
        <ActivityIndicator style={styles.center} />
      ) : user ? (
        <SignedIn user={user} />
      ) : (
        <SignedOut />
      )}
    </SafeAreaView>
  );
}

function SignedOut() {
  const [busy, setBusy] = useState(false);

  const login = async () => {
    setBusy(true);
    try {
      const u = await signInWithGoogle();
      // Jangan diam saja saat batal: pengguna harus tahu apa yang terjadi.
      if (!u) Alert.alert('Login dibatalkan', 'Pilih akun Google untuk melanjutkan.');
    } catch (e) {
      Alert.alert('Login gagal', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Header subtitle="Catatan keuangan & kasir usahamu" />
      <GlassCard>
        <Text style={styles.body}>
          Masuk dengan Google untuk mencadangkan datamu. Setelah login, KeudeQu tetap bisa
          dipakai walau tanpa sinyal.
        </Text>
        <View style={{ height: spacing.md }} />
        <PillButton
          title={busy ? 'Memproses…' : 'Masuk dengan Google'}
          onPress={login}
          disabled={busy}
        />
      </GlassCard>
      <Text style={styles.footer}>{BUILD_LABEL}</Text>
    </ScrollView>
  );
}

function SignedIn({ user }: { user: User }) {
  const biz = useBusiness(user.uid);

  if (biz.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={[styles.caption, { marginTop: spacing.sm }]}>Memuat data usaha…</Text>
      </View>
    );
  }
  if (biz.status === 'error') {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Header subtitle="Terjadi masalah" />
        <GlassCard>
          <Text style={styles.body}>Gagal memuat usaha: {biz.message}</Text>
        </GlassCard>
        <PillButton title="Coba lagi" onPress={biz.retry} />
        <PillButton title="Keluar" variant="secondary" onPress={signOut} />
      </ScrollView>
    );
  }
  if (biz.status === 'none') {
    return (
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header subtitle={`Halo, ${user.displayName ?? 'Kamu'} 👋`} />
        <CreateBusinessScreen uid={user.uid} />
        <PillButton title="Keluar" variant="secondary" onPress={signOut} />
      </ScrollView>
    );
  }
  return <Main user={user} business={biz.business} />;
}

type Tab = 'home' | 'products';

function Main({ user, business }: { user: User; business: Business }) {
  const [tab, setTab] = useState<Tab>('home');
  const isOwner = business.members[user.uid] === 'owner';

  return (
    <View style={styles.flex}>
      <View style={styles.flex}>
        {tab === 'home' ? (
          <ScrollView contentContainerStyle={styles.content}>
            <Header title={business.name} subtitle={isOwner ? 'Pemilik' : 'Kasir'} />
            <GlassCard>
              <Text style={styles.caption}>Masuk sebagai</Text>
              <Text style={styles.title}>{user.displayName ?? user.email}</Text>
            </GlassCard>
            <View style={styles.row}>
              <GlassCard style={styles.flex}>
                <Text style={styles.caption}>Penjualan hari ini</Text>
                <Text style={styles.title}>Rp0</Text>
              </GlassCard>
              <GlassCard style={styles.flex}>
                <Text style={styles.caption}>Transaksi</Text>
                <Text style={styles.title}>0</Text>
              </GlassCard>
            </View>
            <PillButton title="Keluar" variant="secondary" onPress={signOut} />
            <Text style={styles.footer}>{BUILD_LABEL}</Text>
          </ScrollView>
        ) : (
          <View style={styles.flex}>
            <View style={styles.pageHeader}>
              <Header title="Produk" />
            </View>
            <ProductsScreen bizId={business.id} canEdit={isOwner} />
          </View>
        )}
      </View>
      <TabBar<Tab>
        tabs={[
          { key: 'home', label: 'Beranda' },
          { key: 'products', label: 'Produk' },
        ]}
        active={tab}
        onChange={setTab}
      />
    </View>
  );
}

function Header({ title = 'KeudeQu', subtitle }: { title?: string; subtitle?: string }) {
  return (
    <View>
      <Text style={styles.largeTitle} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.md, gap: spacing.md },
  pageHeader: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  largeTitle: { ...typography.largeTitle, color: colors.label, marginTop: spacing.lg },
  subtitle: { ...typography.body, color: colors.secondaryLabel, marginTop: spacing.xs },
  title: { ...typography.title, color: colors.label },
  body: { ...typography.body, color: colors.label },
  caption: { ...typography.caption, color: colors.secondaryLabel, marginBottom: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.md },
  footer: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'center', marginTop: spacing.lg },
});
