import { Canvas, ImageSVG, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';
import { PillButton } from './PillButton';

/** Kartu daftar produk yang masih kosong + tombol tambah (bukan gambar toko — permintaan Nuril). */
const SVG = '<svg width="220" height="170" viewBox="0 0 220 170" xmlns="http://www.w3.org/2000/svg"><rect x="46" y="14" width="138" height="118" rx="22" fill="#E6E9EB"/><rect x="30" y="28" width="150" height="122" rx="24" fill="#FFFFFF" stroke="#101418" stroke-width="3"/><rect x="48" y="50" width="56" height="9" rx="4.5" fill="#101418"/><rect x="48" y="65" width="34" height="7" rx="3.5" fill="#C3CAD0"/><rect x="134" y="52" width="28" height="9" rx="4.5" fill="#3DDC97"/><line x1="44" y1="84" x2="166" y2="84" stroke="#E6E9EB" stroke-width="2"/><rect x="48" y="96" width="56" height="9" rx="4.5" fill="none" stroke="#C3CAD0" stroke-width="2" stroke-dasharray="4 4"/><rect x="134" y="96" width="28" height="9" rx="4.5" fill="none" stroke="#C3CAD0" stroke-width="2" stroke-dasharray="4 4"/><line x1="44" y1="118" x2="166" y2="118" stroke="#E6E9EB" stroke-width="2"/><rect x="48" y="128" width="40" height="9" rx="4.5" fill="none" stroke="#C3CAD0" stroke-width="2" stroke-dasharray="4 4"/><circle cx="176" cy="138" r="24" fill="#3DDC97" stroke="#101418" stroke-width="3"/><path d="M176 127v22M165 138h22" stroke="#101418" stroke-width="4" stroke-linecap="round"/></svg>';

/** Layar Produk saat belum ada produk sama sekali. */
export function EmptyProducts({ onAdd }: { onAdd: () => void }) {
  const svg = useMemo(() => Skia.SVG.MakeFromString(SVG), []);
  return (
    <View style={styles.root}>
      <View style={styles.center}>
        {svg ? (
          <Canvas style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <ImageSVG svg={svg} x={0} y={0} width={220} height={170} />
          </Canvas>
        ) : null}
        <Text style={[font(800, 22), styles.text]} accessibilityRole="header">Belum ada produk</Text>
        <Text style={[font(500, 15, colors.muted), styles.text, styles.lead]}>
          Masukkan yang kamu jual, dari pulsa sampai casing, lengkap dengan modal dan harga jualnya. Untungnya dihitung
          otomatis setiap kali terjual.
        </Text>
      </View>
      <PillButton title="Tambah produk pertama" onPress={onAdd} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, paddingBottom: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  art: { width: 220, height: 170, marginBottom: 16 },
  text: { textAlign: 'center' },
  lead: { lineHeight: 22, maxWidth: 320 },
});
