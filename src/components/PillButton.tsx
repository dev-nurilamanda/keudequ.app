import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font, pressedBg, pressedScale, radius } from '../theme';

type Variant = 'primary' | 'dark' | 'secondary' | 'danger' | 'success' | 'soft';

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

const LOOK: Record<Variant, { bg: string; fg: string }> = {
  primary: { bg: colors.mint, fg: colors.ink }, // "Catat transaksi", "Simpan Rp…"
  dark: { bg: colors.ink, fg: '#FFFFFF' },
  secondary: { bg: colors.card, fg: colors.ink },
  danger: { bg: colors.card, fg: colors.loss }, // "Batalkan transaksi"
  success: { bg: colors.card, fg: colors.profit }, // "Pulihkan transaksi"
  soft: { bg: colors.field, fg: colors.ink }, // "Pelunasan" di atas panel putih
};

/** Tombol pil tinggi 54 (target sentuh lega untuk jempol). */
export function PillButton({ title, onPress, variant = 'primary', disabled, style }: Props) {
  const look = LOOK[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed && !disabled ? pressedBg(look.bg) : look.bg },
        pressed && !disabled && pressedScale,
        disabled && { opacity: 0.45 },
        style,
      ]}
    >
      <Text style={[font(700, 15, look.fg)]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
});
