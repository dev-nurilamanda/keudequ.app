import type { User } from '@react-native-firebase/auth';
import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import appConfig from './app.json';
import { Card } from './src/components/Card';
import { InfoHost } from './src/components/InfoTip';
import { Intro, SPLASH_BG } from './src/components/Intro';
import { PillButton } from './src/components/PillButton';
import { useBusiness } from './src/lib/business';
import { signInWithGoogle, signOut, subscribeAuth } from './src/lib/firebase';
import { MainTabs } from './src/navigation/MainTabs';
import { CreateBusinessScreen } from './src/screens/CreateBusinessScreen';
import { LoginScreen, type LoginResult } from './src/screens/LoginScreen';
import { colors, font, spacing, type } from './src/theme';

// Splash (latar gelap polos) tetap tampil sampai status login diketahui. Halaman login menutupnya
// sendiri; bila sudah login, layar pembuka (Intro, latar sama) mengambil alih sampai data usaha siap.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ fade: true, duration: 250 });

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
      <InfoHost>{fontsLoaded || fontError ? <Root /> : <View style={styles.splash} />}</InfoHost>
    </SafeAreaProvider>
  );
}

function Root() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [appReady, setAppReady] = useState(false);
  const [intro, setIntro] = useState(true);
  const finishIntro = useCallback(() => setIntro(false), []);
  const markReady = useCallback(() => setAppReady(true), []);

  useEffect(
    () =>
      subscribeAuth((u) => {
        setUser(u);
        setReady(true);
      }),
    [],
  );

  useEffect(() => {
    // Intro berlatar sama dengan splash sudah di atas → splash boleh ditutup tanpa terlihat berganti.
    if (ready && user) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready, user]);

  // Pengaman: data usaha tak kunjung siap (mis. jaringan macet) → Intro tetap menyingkir setelah 6 detik.
  useEffect(() => {
    const t = setTimeout(markReady, 6000);
    return () => clearTimeout(t);
  }, [markReady]);

  if (!ready) return <View style={styles.splash} />;
  if (!user) return <SignedOut />;
  return (
    <>
      <SignedIn user={user} onReady={markReady} />
      {intro ? <Intro done={appReady} onFinish={finishIntro} /> : null}
    </>
  );
}

function SignedOut() {
  const login = async (): Promise<LoginResult> => {
    try {
      const u = await signInWithGoogle();
      // Batal tidak boleh diam saja: halaman login menampilkan "Masuk dibatalkan".
      return u ? 'success' : 'cancelled';
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/network|NETWORK_ERROR|7:/i.test(msg)) return 'offline';
      // Pesan teknis tetap ditampilkan: dibutuhkan saat debugging (mis. DEVELOPER_ERROR).
      Alert.alert('Login gagal', msg);
      return 'error';
    }
  };

  return <LoginScreen onLogin={login} buildLabel={BUILD_LABEL} />;
}

function SignedIn({ user, onReady }: { user: User; onReady: () => void }) {
  const biz = useBusiness(user.uid);
  useEffect(() => {
    if (biz.status !== 'loading') onReady();
  }, [biz.status, onReady]);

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
  splash: { flex: 1, backgroundColor: SPLASH_BG },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.md, gap: spacing.md },
  largeTitle: { ...type.title, fontSize: 34, letterSpacing: -0.6 },
  subtitle: { ...font(500, 16, colors.muted), marginTop: spacing.xs },
  body: { ...font(500, 16), lineHeight: 23 },
  card: { padding: 20, gap: 16 },
  footer: { ...type.tiny, textAlign: 'center', marginTop: spacing.lg },
});
