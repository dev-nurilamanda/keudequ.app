import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props<T extends string> = {
  tabs: { key: T; label: string; icon: IconName; iconOn: IconName }[];
  active: T;
  onChange: (key: T) => void;
  /** Layar berlatar putih (Penjualan): wadah putih, pil abu-abu. */
  onWhite?: boolean;
};

/** Tab bar pil putih; tab aktif hitam — senada dengan pilihan cara bayar. */
export function TabBar<T extends string>({ tabs, active, onChange, onWhite }: Props<T>) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.outer, onWhite && styles.outerWhite, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={[styles.bar, onWhite && styles.barOnWhite]} accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              onPress={() => onChange(t.key)}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Ionicons name={on ? t.iconOn : t.icon} size={20} color={on ? '#FFFFFF' : colors.muted} />
              <Text style={font(600, tabs.length > 4 ? 10.5 : 11, on ? '#FFFFFF' : colors.muted)} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 16, paddingTop: 6, backgroundColor: colors.background },
  bar: { flexDirection: 'row', padding: 4, borderRadius: 32, backgroundColor: colors.card, gap: 2 },
  outerWhite: { backgroundColor: colors.card },
  barOnWhite: { backgroundColor: colors.background },
  tab: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, gap: 1 },
  tabOn: { backgroundColor: colors.ink },
});
