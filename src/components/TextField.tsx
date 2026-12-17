import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

type Props = TextInputProps & { label: string; hint?: string };

/** Kolom isian full rounded bergaya iOS. */
export function TextField({ label, hint, style, ...rest }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.secondaryLabel}
        style={[styles.input, style]}
        {...rest}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.secondaryLabel, marginLeft: spacing.md },
  input: {
    ...typography.body,
    color: colors.label,
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.separator,
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.md - 4,
  },
  hint: { ...typography.caption, color: colors.secondaryLabel, marginLeft: spacing.md },
});
