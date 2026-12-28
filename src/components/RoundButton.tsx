import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { colors, pressedBg, pressedScale } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tombol ikon bulat 44 (kembali, tutup, tambah). */
export function RoundButton({
  name,
  onPress,
  label,
  bg = colors.card,
  color = colors.ink,
}: {
  name: IconName;
  onPress: () => void;
  label: string;
  bg?: string;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.btn, { backgroundColor: pressed ? pressedBg(bg) : bg }, pressed && pressedScale]}
    >
      <Ionicons name={name} size={22} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
