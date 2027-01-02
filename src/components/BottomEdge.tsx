import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { TabActive, useInSubPage } from '../navigation/tabActive';
import { colors } from '../theme';
import { EdgeBlur } from './EdgeBlur';
import { useTabBarHeight } from './TabBar';

/** Blur asli hanya di Android 12+; di bawah itu berat, jadi tepinya memudar biasa. */
const CAN_BLUR = Platform.OS === 'android' && Number(Platform.Version) >= 31;
/** Blur mulai segini di atas tombol/menu, lalu naik pelan (tingkatnya di modules/edge-blur). Akhir daftar diberi jarak yang sama supaya baris terakhir tajam. */
export const RISE = 24;

type Props = {
  /** Tombol yang mengambang di atas menu. */
  footer?: ReactNode;
  /** Halaman berlatar putih (Penjualan). */
  onWhite?: boolean;
  /** Warna di belakang daftar. */
  behind?: string;
  /** `space` = tinggi tombol + menu: tambahkan ke paddingBottom daftar supaya baris terakhir bisa naik ke atasnya. */
  children: (space: number) => ReactNode;
};

/** Daftar satu layar penuh yang mengabur di tepi bawah, di belakang tombol dan menu (Nuril 29 Des). */
export function BottomEdge({ footer, onWhite, behind = colors.background, children }: Props) {
  const tabBar = useTabBarHeight();
  const [footerHeight, setFooterHeight] = useState(64);
  // Halaman dalam tanpa menu: blurnya tipis saja, di sekitar garis geser HP (Nuril 2 Jan).
  const rise = useInSubPage() ? 10 : RISE;
  const space = tabBar + (footer ? footerHeight : 0);

  const rgb = onWhite ? '255,255,255' : '241,243,244'; // colors.card / colors.background
  // Tirai tipis di atas blur, naik pelan juga; tanpa blur, tirainya sendiri yang menutup.
  const veil: [number, number][] = CAN_BLUR ? [[0, 0], [20, 0.05], [40, 0.16], [80, 0.35], [140, 0.45]] : [[0, 0], [8, 0.08], [18, 0.3], [30, 0.6], [44, 0.82], [66, 0.94]];
  const stops = veil.map(([y, a]) => `rgba(${rgb},${a}) ${y}px`).join(', ');

  return (
    <View style={styles.flex}>
      <TabBlur edge={space + rise}>
        <View style={[styles.flex, { backgroundColor: behind }]}>{children(space)}</View>
      </TabBlur>
      <View style={[styles.edge, { height: space + rise, experimental_backgroundImage: `linear-gradient(to bottom, ${stops})` }]} pointerEvents="none" />
      {footer ? (
        <View style={[styles.footer, { bottom: tabBar }]} pointerEvents="box-none" onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Tab yang tidak terlihat melepas blurnya (hemat memori), setelah animasi pindah tab selesai.
 * Terpisah dari BottomEdge, supaya pindah tab tidak menghitung ulang seluruh daftarnya.
 */
function TabBlur({ edge, children }: { edge: number; children: ReactNode }) {
  const active = useContext(TabActive);
  const [shown, setShown] = useState(active);
  useEffect(() => {
    const t = setTimeout(() => setShown(active), 500);
    return () => clearTimeout(t);
  }, [active]);
  return (
    <EdgeBlur edge={CAN_BLUR && (active || shown) ? edge : 0} style={styles.flex}>
      {children}
    </EdgeBlur>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  footer: { position: 'absolute', left: 0, right: 0 },
});
