import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, font } from '../theme';

type Props = TextInputProps & { label: string; hint?: string; tone?: 'card' | 'field' };

/**
 * Kolom isian full rounded. tone "card" = putih (di atas latar abu),
 * "field" = abu (di dalam kartu putih).
 */
export function TextField({ label, hint, style, tone = 'card', ...rest }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        style={[styles.input, { backgroundColor: tone === 'card' ? colors.card : colors.field }, style]}
        {...rest}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { ...font(600, 13, colors.muted), marginLeft: 16 },
  input: { ...font(600, 15), height: 48, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 0 },
  hint: { ...font(500, 12.5, colors.muted), marginLeft: 16 },
});
