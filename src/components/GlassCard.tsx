import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';

/** Kartu "glass flat": semi-transparan, sudut membulat, tanpa blur. */
export function GlassCard({ style, ...rest }: ViewProps) {
  return <View style={[styles.card, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.glass,
    borderColor: colors.glassBorder,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.md,
    ...shadow,
  },
});
