import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';

/** Lencana angka merah (Pengingat belum selesai). Dibaca lewat label tombol induknya. */
export function CountBadge({ count, small }: { count: number; small?: boolean }) {
  if (!count) return null;
  const size = small ? 17 : 22;
  return (
    <View style={[styles.badge, { minWidth: size, height: size, borderRadius: size / 2, paddingHorizontal: small ? 4 : 6 }]}>
      <Text style={font(700, small ? 10 : 12, '#FFFFFF')} allowFontScaling={false}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { backgroundColor: colors.loss, alignItems: 'center', justifyContent: 'center' },
});
