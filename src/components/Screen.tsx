import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../theme';

type Props = {
  title: string;
  subtitle?: string;
  /** Elemen di kanan judul (badge sinkron, avatar, tombol ＋). */
  right?: ReactNode;
  children: ReactNode;
};

/** Kerangka layar: judul besar gaya iOS + jarak aman dari status bar (edge-to-edge). */
export function Screen({ title, subtitle, right, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  titleWrap: { flex: 1 },
  title: { ...typography.largeTitle, color: colors.label },
  subtitle: { ...typography.body, color: colors.secondaryLabel, marginTop: 2 },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: 6 },
  body: { flex: 1 },
});
