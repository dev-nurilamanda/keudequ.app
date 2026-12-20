import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { SyncStatus } from '../lib/sync';
import { colors, font } from '../theme';

/** Penanda sinkron: pengguna offline-first harus tahu datanya sudah aman di server atau belum. */
/** compact: ikon saja saat aman/offline, ikon + angka saat ada yang belum terkirim. */
/**
 * quiet: tidak tampil saat semua tersimpan (keputusan Nuril 20 Des: awan di kepala halaman mengganggu).
 * Hanya muncul saat ada masalah (offline / belum terkirim) — saat itulah kasir perlu tahu.
 */
export function SyncBadge({ status, compact, quiet }: { status: SyncStatus; compact?: boolean; quiet?: boolean }) {
  if (quiet && status.state === 'synced') return null;
  const v =
    status.state === 'synced'
      ? { icon: 'cloud-done-outline' as const, text: 'Tersimpan', color: colors.profit }
      : status.state === 'pending'
        ? { icon: 'cloud-upload-outline' as const, text: `${status.count} belum terkirim`, color: colors.debt }
        : { icon: 'cloud-offline-outline' as const, text: 'Offline', color: colors.muted };
  return (
    <View style={styles.badge} accessibilityLabel={`Status sinkron: ${v.text}`}>
      <Ionicons name={v.icon} size={14} color={v.color} />
      {compact && status.state !== 'pending' ? null : (
        <Text style={font(600, 12, v.color)}>{compact && status.state === 'pending' ? status.count : v.text}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.card,
  },
});
