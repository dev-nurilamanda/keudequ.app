import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { User } from '@react-native-firebase/auth';
import { GlassCard } from './src/components/GlassCard';
import { PillButton } from './src/components/PillButton';
import { signInWithGoogle, signOut, subscribeAuth } from './src/lib/firebase';
import { colors, spacing, typography } from './src/theme';
import appConfig from './app.json';

/** Mis. "v1.0.0 · 7316ac7" — cocokkan dengan commit di GitHub Actions. */
const BUILD_LABEL = `v${appConfig.expo.version} · ${process.env.EXPO_PUBLIC_BUILD_ID ?? 'dev'}`;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      subscribeAuth((u) => {
        setUser(u);
        setReady(true);
      }),
    [],
  );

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
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.largeTitle}>KeudeQu</Text>
        <Text style={styles.subtitle}>Catatan keuangan & kasir usahamu</Text>

        {!ready ? null : user ? (
          <>
            <GlassCard>
              <Text style={styles.caption}>Masuk sebagai</Text>
              <Text style={styles.title}>{user.displayName ?? user.email}</Text>
            </GlassCard>
            <View style={styles.row}>
              <GlassCard style={styles.stat}>
                <Text style={styles.caption}>Penjualan hari ini</Text>
                <Text style={styles.title}>Rp0</Text>
              </GlassCard>
              <GlassCard style={styles.stat}>
                <Text style={styles.caption}>Transaksi</Text>
                <Text style={styles.title}>0</Text>
              </GlassCard>
            </View>
            <PillButton title="Keluar" variant="secondary" onPress={signOut} />
          </>
        ) : (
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
        )}
        <Text style={styles.footer}>{BUILD_LABEL}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  largeTitle: { ...typography.largeTitle, color: colors.label, marginTop: spacing.lg },
  subtitle: { ...typography.body, color: colors.secondaryLabel, marginBottom: spacing.sm },
  title: { ...typography.title, color: colors.label },
  body: { ...typography.body, color: colors.label },
  caption: { ...typography.caption, color: colors.secondaryLabel, marginBottom: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1 },
  footer: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'center', marginTop: spacing.lg },
});
