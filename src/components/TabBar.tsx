import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props<T extends string> = {
  tabs: { key: T; label: string; icon: IconName; iconOn: IconName; badge?: number }[];
  active: T;
  onChange: (key: T) => void;
};

/** Tab bar pil mengambang dengan ikon + label, di atas inset navigasi Android. */
export function TabBar<T extends string>({ tabs, active, onChange }: Props<T>) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={styles.bar}>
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
              <View>
                <Ionicons name={on ? t.iconOn : t.icon} size={22} color={on ? colors.primary : colors.secondaryLabel} />
                {t.badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{t.badge > 99 ? '99+' : t.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, backgroundColor: colors.background },
  bar: {
    flexDirection: 'row',
    padding: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.separator,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.pill, gap: 2 },
  tabOn: { backgroundColor: 'rgba(0,122,255,0.10)' },
  label: { fontSize: 11, fontWeight: '600', color: colors.secondaryLabel },
  labelOn: { color: colors.primary },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
