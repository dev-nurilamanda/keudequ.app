import type { User } from '@react-native-firebase/auth';
import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import appConfig from './app.json';
import { Card } from './src/components/Card';
import { PillButton } from './src/components/PillButton';
import { useBusiness } from './src/lib/business';
import { signInWithGoogle, signOut, subscribeAuth } from './src/lib/firebase';
import { MainTabs } from './src/navigation/MainTabs';
import { CreateBusinessScreen } from './src/screens/CreateBusinessScreen';
import { colors, font, spacing, type } from './src/theme';

/**
 * Mis. "v1.0.0 (build 16) · 7e60233" — sebutkan ini setiap melaporkan bug:
 * versi = rilis, build = nomor run "Build Android" di GitHub Actions, kode = commit.
 */
const BUILD_NUMBER = process.env.EXPO_PUBLIC_BUILD_NUMBER;
const BUILD_LABEL = `v${appConfig.expo.version}${BUILD_NUMBER ? ` (build ${BUILD_NUMBER})` : ''} · ${process.env.EXPO_PUBLIC_BUILD_ID ?? 'dev'}`;

export default function App() {
  // Font dimuat dari aset lokal (bukan internet), jadi cepat & tetap jalan offline.
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {fontsLoaded || fontError ? <Root /> : <View style={styles.root} />}
    </SafeAreaProvider>
  );
}

function Root() {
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

  if (!ready) return <Centered />;
  return user ? <SignedIn user={user} /> : <SignedOut />;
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
    <Page title="KeudeQu" subtitle="Catatan penjualan & untung usahamu">
      <View style={styles.hero}>
        <Text style={font(500, 15, '#FFFFFF')}>Untung hari ini</Text>
        <Text style={font(800, 28, colors.mint)}>Rp0</Text>
        <Text style={font(500, 13, colors.heroMuted)}>Catat setiap penjualan, lihat untungmu langsung.</Text>
      </View>
      <Card style={styles.card}>
        <Text style={styles.body}>
          Masuk dengan Google untuk mencadangkan datamu. Setelah login, KeudeQu tetap bisa dipakai walau tanpa
          sinyal.
        </Text>
        <PillButton title={busy ? 'Memproses…' : 'Masuk dengan Google'} onPress={login} disabled={busy} />
      </Card>
      <Text style={styles.footer}>{BUILD_LABEL}</Text>
    </Page>
  );
}

function SignedIn({ user }: { user: User }) {
  const biz = useBusiness(user.uid);

  if (biz.status === 'loading') return <Centered text="Memuat data usaha…" />;
  if (biz.status === 'error') {
    return (
      <Page title="KeudeQu" subtitle="Terjadi masalah">
        <Card style={styles.card}>
          <Text style={styles.body}>Gagal memuat usaha: {biz.message}</Text>
        </Card>
        <PillButton title="Coba lagi" onPress={biz.retry} />
        <PillButton title="Keluar" variant="danger" onPress={signOut} />
      </Page>
    );
  }
  if (biz.status === 'none') {
    return (
      <Page title="KeudeQu" subtitle={`Halo, ${user.displayName ?? 'Kamu'} 👋`}>
        <CreateBusinessScreen uid={user.uid} />
        <PillButton title="Keluar" variant="danger" onPress={signOut} />
      </Page>
    );
  }
  return <MainTabs user={user} business={biz.business} buildLabel={BUILD_LABEL} />;
}

/** Halaman sederhana (sebelum masuk aplikasi utama) yang menghormati safe area. */
function Page({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        <Text style={styles.largeTitle}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
  );
}

function Centered({ text }: { text?: string }) {
  return (
    <View style={[styles.root, styles.center]}>
      <ActivityIndicator color={colors.ink} />
      {text ? <Text style={[styles.subtitle, { marginTop: spacing.sm }]}>{text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.md, gap: spacing.md },
  largeTitle: { ...type.title, fontSize: 34, letterSpacing: -0.6 },
  subtitle: { ...font(500, 16, colors.muted), marginTop: spacing.xs },
  body: { ...font(500, 16), lineHeight: 23 },
  card: { padding: 20, gap: 16 },
  hero: { borderRadius: 28, backgroundColor: colors.ink, padding: 20, gap: 6 },
  footer: { ...type.tiny, textAlign: 'center', marginTop: spacing.lg },
});
