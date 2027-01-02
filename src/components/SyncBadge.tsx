import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SyncStatus } from '../lib/sync';
import { colors, font } from '../theme';

/** Penanda sinkron: pengguna offline-first harus tahu datanya sudah aman di server atau belum. */
/** compact: ikon saja. */
/**
 * quiet: tidak tampil saat semua tersimpan (keputusan Nuril 20 Des: awan di kepala halaman mengganggu).
 * Hanya muncul saat ada masalah (offline / belum terkirim) — saat itulah kasir perlu tahu. Ditunggu 2 detik dulu:
 * pengiriman yang lancar selesai dalam sekejap dan awannya hanya berkedip (Nuril 2 Jan).
 */
export function SyncBadge({ status, compact, quiet }: { status: SyncStatus; compact?: boolean; quiet?: boolean }) {
  const saved = status.state === 'synced';
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (saved || !quiet) return;
    const t = setTimeout(() => setLate(true), 2000);
    return () => {
      clearTimeout(t);
      setLate(false);
    };
  }, [saved, quiet]);
  if (quiet && (saved || !late)) return null;
  const v =
    status.state === 'synced'
      ? { icon: 'cloud-done-outline' as const, text: 'Tersimpan', color: colors.profit }
      : status.state === 'pending'
        ? { icon: 'cloud-upload-outline' as const, text: 'Belum terkirim', color: colors.debt }
        : { icon: 'cloud-offline-outline' as const, text: 'Offline', color: colors.muted };
  return (
    <View style={styles.badge} accessibilityLabel={`Status sinkron: ${v.text}`}>
      <Ionicons name={v.icon} size={14} color={v.color} />
      {compact ? null : <Text style={font(600, 12, v.color)}>{v.text}</Text>}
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
