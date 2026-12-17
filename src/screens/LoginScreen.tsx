import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Divider } from '../components/Card';
import { colors, font, radius } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'flash', title: 'Catat dalam hitungan detik', text: 'Pilih produk, isi harga, simpan. Pas untuk antrean di konter.' },
  { icon: 'trending-up', title: 'Untung langsung terlihat', text: 'Modal, harga jual, dan untung dihitung otomatis setiap transaksi.' },
  { icon: 'cloud-done', title: 'Tetap jalan tanpa sinyal', text: 'Data tersimpan di HP, lalu dicadangkan ke server saat online.' },
];

/**
 * Halaman masuk. Tidak menampilkan angka apa pun: sebelum login belum ada data,
 * dan angka contoh bisa dikira data sungguhan.
 */
export function LoginScreen({ busy, onLogin, buildLabel }: { busy: boolean; onLogin: () => void; buildLabel: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Text style={font(800, 34, colors.mint)}>Q</Text>
          </View>
          <Text style={[font(800, 34), styles.tight]}>KeudeQu</Text>
          <Text style={[font(500, 16, colors.muted), styles.centerText]}>
            Kasir & catatan untung untuk konter dan toko kecil.
          </Text>
        </View>

        <Card>
          {POINTS.map((p, i) => (
            <View key={p.title}>
              {i ? <Divider /> : null}
              <View style={styles.point}>
                <View style={styles.icon}>
                  <Ionicons name={p.icon} size={20} color={colors.mint} />
                </View>
                <View style={styles.flex}>
                  <Text style={font(700, 15)}>{p.title}</Text>
                  <Text style={font(500, 13, colors.muted)}>{p.text}</Text>
                </View>
              </View>
            </View>
          ))}
        </Card>
      </ScrollView>

      <View style={styles.bottom}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy }}
          onPress={onLogin}
          disabled={busy}
          style={({ pressed }) => [styles.google, (pressed || busy) && { opacity: 0.75 }]}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="logo-google" size={20} color="#FFFFFF" />}
          <Text style={font(700, 16, '#FFFFFF')}>{busy ? 'Memproses…' : 'Masuk dengan Google'}</Text>
        </Pressable>
        <Text style={[font(500, 12, colors.muted), styles.centerText]}>
          Datamu disimpan di server Google Firebase dan terhubung ke akun Google-mu.
        </Text>
        <Text style={[font(500, 12, colors.faint), styles.centerText]}>{buildLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: 16, gap: 28, paddingBottom: 16 },
  brand: { alignItems: 'center', gap: 8, paddingTop: 16 },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  tight: { letterSpacing: -0.6 },
  centerText: { textAlign: 'center' },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  bottom: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  google: {
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
});
