import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors, radius } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tombol ikon bulat 40pt (target sentuh nyaman). */
export function IconButton({
  name,
  onPress,
  label,
  filled,
}: {
  name: IconName;
  onPress: () => void;
  label: string;
  filled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.btn, filled && styles.filled, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={name} size={22} color={filled ? '#fff' : colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  filled: { backgroundColor: colors.primary },
});
