import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { Easing, ReduceMotion, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font } from '../theme';
import { useInSubPage } from '../navigation/tabActive';
import { CountBadge } from './CountBadge';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Tab<T extends string> = {
  key: T;
  label: string;
  icon: IconName;
  iconOn: IconName;
  /** Lencana angka di sudut ikon; 0 = tidak tampil. */
  badge?: number;
};

type Props<T extends string> = {
  tabs: Tab<T>[];
  active: T;
  onChange: (key: T) => void;
  /** Layar berlatar putih (Penjualan): wadah putih, pil abu-abu. */
  onWhite?: boolean;
  /** Halaman dalam terbuka: menu turun keluar layar. */
  hidden?: boolean;
};

const EASE = {
  duration: 280,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
};
const INK_CLEAR = 'rgba(16,20,24,0)'; // colors.ink (#101418) transparan: warna tidak memudar lewat abu-abu

const useBottomGap = () => Math.max(useSafeAreaInsets().bottom, 8);
/** Tinggi menu yang mengambang di atas isi layar: jarak atas 6 + pil 60 + tepi bawah HP. Di halaman dalam tinggal tepi bawahnya. */
export const useTabBarHeight = () => {
  const gap = useBottomGap();
  return useInSubPage() ? gap : 66 + gap;
};

/**
 * Tab bar pil putih (Nuril 21 Des, draf video): tab aktif = pil hitam ikon + nama yang melebar halus,
 * tab lain hanya ikon. Mengambang di atas daftar (Nuril 29 Des). Animasi di UI thread (Reanimated), jadi tetap halus walau layar sedang dimuat.
 */
export function TabBar<T extends string>({ tabs, active, onChange, onWhite, hidden = false }: Props<T>) {
  const paddingBottom = useBottomGap();
  const away = useSharedValue(hidden ? 1 : 0);
  useEffect(() => {
    away.value = withTiming(hidden ? 1 : 0, EASE);
  }, [hidden, away]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: away.value * (70 + paddingBottom) }] }));
  return (
    <Animated.View style={[styles.outer, { paddingBottom }, slide]} pointerEvents={hidden ? 'none' : 'box-none'} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
      <View style={[styles.bar, onWhite && styles.barOnWhite]} accessibilityRole="tablist">
        {tabs.map((t) => (
          <TabItem key={t.key} tab={t} on={t.key === active} onPress={() => onChange(t.key)} />
        ))}
      </View>
    </Animated.View>
  );
}

function TabItem<T extends string>({ tab, on, onPress }: { tab: Tab<T>; on: boolean; onPress: () => void }) {
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.value = withTiming(on ? 1 : 0, EASE);
  }, [on, p]);

  const pill = useAnimatedStyle(() => ({
    flexGrow: 1 + 1.7 * p.value,
    backgroundColor: interpolateColor(p.value, [0, 1], [INK_CLEAR, colors.ink]),
  }));
  const label = useAnimatedStyle(() => ({
    opacity: p.value,
    maxWidth: 110 * p.value,
    marginLeft: 7 * p.value,
  }));

  return (
    <Animated.View style={[styles.tab, pill]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} pengingat` : tab.label}
        onPress={onPress}
        style={styles.press}
      >
        <View>
          <Ionicons name={on ? tab.iconOn : tab.icon} size={21} color={on ? '#FFFFFF' : colors.muted} />
          {tab.badge ? (
            <View style={styles.badge}>
              <CountBadge count={tab.badge} small />
            </View>
          ) : null}
        </View>
        <Animated.Text style={[font(700, 13, '#FFFFFF'), label]} numberOfLines={1}>
          {tab.label}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  bar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 32,
    backgroundColor: colors.card,
    gap: 2,
  },
  barOnWhite: { backgroundColor: colors.background },
  tab: { flexBasis: 0, height: 52, borderRadius: 26, overflow: 'hidden' },
  // Dari kiri, supaya angka panjang melebar ke luar ikon, bukan menutupinya.
  badge: { position: 'absolute', top: -7, left: 12 },
  press: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});
