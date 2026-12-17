import type { User } from '@react-native-firebase/auth';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import appConfig from './app.json';
import { GlassCard } from './src/components/GlassCard';
import { PillButton } from './src/components/PillButton';
import { useBusiness } from './src/lib/business';
import { signInWithGoogle, signOut, subscribeAuth } from './src/lib/firebase';
import { MainTabs } from './src/navigation/MainTabs';
import { CreateBusinessScreen } from './src/screens/CreateBusinessScreen';
import { colors, spacing, typography } from './src/theme';

/** Mis. "v1.0.0 · 7316ac7" — cocokkan dengan commit di GitHub Actions. */
const BUILD_LABEL = `v${appConfig.expo.version} · ${process.env.EXPO_PUBLIC_BUILD_ID ?? 'dev'}`;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Root />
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
    <Page title="KeudeQu" subtitle="Catatan keuangan & kasir usahamu">
      <GlassCard>
        <Text style={styles.body}>
          Masuk dengan Google untuk mencadangkan datamu. Setelah login, KeudeQu tetap bisa dipakai walau tanpa
          sinyal.
        </Text>
        <View style={{ height: spacing.md }} />
        <PillButton title={busy ? 'Memproses…' : 'Masuk dengan Google'} onPress={login} disabled={busy} />
      </GlassCard>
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
        <GlassCard>
          <Text style={styles.body}>Gagal memuat usaha: {biz.message}</Text>
        </GlassCard>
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
      <ActivityIndicator />
      {text ? <Text style={[styles.subtitle, { marginTop: spacing.sm }]}>{text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.md, gap: spacing.md },
  largeTitle: { ...typography.largeTitle, color: colors.label },
  subtitle: { ...typography.body, color: colors.secondaryLabel, marginTop: spacing.xs },
  body: { ...typography.body, color: colors.label },
  footer: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'center', marginTop: spacing.lg },
});
