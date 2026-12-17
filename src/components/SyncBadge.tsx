import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { SyncStatus } from '../lib/sync';
import { colors, radius, spacing, typography } from '../theme';

/** Penanda sinkron: pengguna offline-first harus tahu datanya sudah aman di server atau belum. */
export function SyncBadge({ status }: { status: SyncStatus }) {
  const v =
    status.state === 'synced'
      ? { icon: 'cloud-done-outline' as const, text: 'Tersimpan', color: colors.success }
      : status.state === 'pending'
        ? { icon: 'cloud-upload-outline' as const, text: `${status.count} belum terkirim`, color: colors.warning }
        : { icon: 'cloud-offline-outline' as const, text: 'Offline', color: colors.secondaryLabel };
  return (
    <View style={[styles.badge, { borderColor: v.color }]} accessibilityLabel={`Status sinkron: ${v.text}`}>
      <Ionicons name={v.icon} size={14} color={v.color} />
      <Text style={[styles.text, { color: v.color }]}>{v.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  text: { ...typography.caption, fontSize: 12, fontWeight: '600' },
});
