import { StyleSheet, Text, View } from 'react-native';
import { formatRupiah } from '../lib/format';
import { formatTime } from '../lib/reports';
import { PAYMENT_LABEL, type Sale } from '../lib/sales';
import { colors, spacing, typography } from '../theme';

/** Satu penjualan: jam, ringkasan item, metode, total, status sinkron. */
export function SaleRow({ sale }: { sale: Sale }) {
  const first = sale.items[0];
  const more = sale.items.length - 1;
  return (
    <View style={styles.row}>
      <Text style={styles.time}>{formatTime(sale.clientCreatedAt)}</Text>
      <View style={styles.flex}>
        <Text style={styles.items} numberOfLines={1}>
          {first ? `${first.qty}× ${first.name}` : '—'}
          {more > 0 ? ` +${more} lainnya` : ''}
        </Text>
        <Text style={styles.meta}>
          {PAYMENT_LABEL[sale.paymentMethod]}
          {sale.pending ? ' · belum terkirim' : ''}
        </Text>
      </View>
      <Text style={styles.total}>{formatRupiah(sale.total)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  time: { ...typography.caption, color: colors.secondaryLabel, width: 42 },
  flex: { flex: 1 },
  items: { ...typography.body, color: colors.label },
  meta: { ...typography.caption, color: colors.secondaryLabel, marginTop: 2 },
  total: { ...typography.body, fontWeight: '600', color: colors.label },
});
