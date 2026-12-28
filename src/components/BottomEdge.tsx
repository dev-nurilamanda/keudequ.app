import { BlurTargetView, BlurView } from 'expo-blur';
import { useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { TabActive } from '../navigation/tabActive';
import { colors } from '../theme';
import { useTabBarHeight } from './TabBar';

/** Blur asli hanya di Android 12+; di bawah itu berat, jadi tepinya memudar biasa. */
const CAN_BLUR = Platform.OS !== 'android' || Number(Platform.Version) >= 31;
/** Tinggi tepi di atas tombol/menu = dua lapis pertama BANDS. Jarak akhir daftar minimal segini supaya baris terakhir tajam. */
export const RISE = 32;
/**
 * Makin ke bawah makin kabur (kekuatan dalam dp); lapis terakhir mengisi sisanya.
 * Tiap lapis menggambar ulang satu layar penuh di GPU: jangan ditambah tanpa diuji di HP.
 */
const BANDS = [
  { height: 14, blur: 1.2 },
  { height: 18, blur: 3.5 },
  { height: 0, blur: 8 },
];
const intensity = (dp: number) => Math.min(100, Math.round(dp * 1.73 * PixelRatio.get()));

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
  const target = useRef<ComponentRef<typeof View>>(null);
  const space = tabBar + (footer ? footerHeight : 0);

  // Tab yang tidak terlihat melepas blurnya (hemat memori), setelah animasi pindah tab selesai.
  const active = useContext(TabActive);
  const [shown, setShown] = useState(active);
  useEffect(() => {
    const t = setTimeout(() => setShown(active), 500);
    return () => clearTimeout(t);
  }, [active]);
  const blur = CAN_BLUR && (active || shown);

  const rgb = onWhite ? '255,255,255' : '241,243,244'; // colors.card / colors.background
  const stops = CAN_BLUR
    ? `rgba(${rgb},0) 0%, rgba(${rgb},0.5) 45%, rgba(${rgb},0.7) 100%`
    : `rgba(${rgb},0) 0%, rgba(${rgb},0.96) 45%, rgba(${rgb},1) 100%`;

  return (
    <View style={styles.flex}>
      <BlurTargetView ref={target} style={styles.flex}>
        {/* Latar di dalam target: latar milik target sendiri tidak ikut dikaburkan. */}
        <View style={[styles.flex, { backgroundColor: behind }]}>{children(space)}</View>
      </BlurTargetView>
      <View style={[styles.edge, { height: space + RISE }]} pointerEvents="none">
        {blur
          ? BANDS.map((b) => (
              <BlurView
                key={b.blur}
                blurTarget={target}
                blurMethod="dimezisBlurViewSdk31Plus"
                tint="light"
                intensity={intensity(b.blur)}
                style={b.height ? { height: b.height } : styles.flex}
              />
            ))
          : null}
        <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: `linear-gradient(to bottom, ${stops})` }]} />
      </View>
      {footer ? (
        <View style={[styles.footer, { bottom: tabBar }]} pointerEvents="box-none" onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  footer: { position: 'absolute', left: 0, right: 0 },
});
