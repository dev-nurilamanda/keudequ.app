import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Baris menu pengaturan: ikon, judul, nilai saat ini, panah (bila bisa dibuka). */
export function SettingsRow({
  icon,
  title,
  value,
  onPress,
  right,
  accessibilityHint,
}: {
  icon: IconName;
  title: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
    >
      <View style={styles.icon}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <Text style={[font(600, 15), styles.flex]} numberOfLines={1}>{title}</Text>
      {right}
      {value ? <Text style={[font(500, 14, colors.muted), styles.value]} numberOfLines={1}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 58, backgroundColor: colors.card },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  value: { maxWidth: '45%' },
});
