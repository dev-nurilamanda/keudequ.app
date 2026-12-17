import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../lib/format';
import { paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatTime } from '../lib/reports';
import { colors, font } from '../theme';

/** Lebar kolom angka — dipakai juga oleh kepala tabel supaya rata. */
export const COLS = { modal: 64, jual: 64, untung: 58, gap: 6 } as const;

/** Satu baris tabel penjualan: nama + jam/cara bayar | Modal | Jual | Untung. */
export function SaleRow({ sale, first, onPress }: { sale: Sale; first: boolean; onPress: () => void }) {
  const cost = saleCost(sale);
  const off = sale.voided;
  const debt = sale.paymentMethod === 'debt' && !off;
  const sub = `${formatTime(sale.clientCreatedAt)}, ${
    off ? 'dibatalkan' : debt ? `utang ${sale.debtor ?? ''}`.trim() : paymentLabel(sale)
  }${sale.pending ? ' · belum terkirim' : ''}`;
  const fg = off ? colors.faint : colors.ink;
  const strike = off ? ({ textDecorationLine: 'line-through' } as const) : null;
  const profitColor = off ? colors.faint : sale.profit < 0 ? colors.loss : colors.profit;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${saleTitle(sale.items)}, ${sub}, untung ${formatNumber(sale.profit)}`}
      style={({ pressed }) => [styles.row, !first && styles.border, pressed && { backgroundColor: colors.field }]}
    >
      <View style={styles.name}>
        <Text style={[font(600, 14, fg), strike]} numberOfLines={2}>{saleTitle(sale.items)}</Text>
        <Text style={font(500, 12, debt ? colors.debt : colors.muted)} numberOfLines={1}>{sub}</Text>
      </View>
      <Num w={COLS.modal} style={[font(500, 14, fg), strike]} value={cost} />
      <Num w={COLS.jual} style={[font(600, 14, fg), strike]} value={sale.total} />
      <Num w={COLS.untung} style={[font(700, 14, profitColor), strike]} value={sale.profit} />
    </Pressable>
  );
}

function Num({ w, style, value }: { w: number; style: object; value: number }) {
  return (
    <Text style={[style, { width: w, textAlign: 'right' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
      {formatNumber(value)}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: COLS.gap,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: colors.card,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flex: 1, gap: 2 },
});
