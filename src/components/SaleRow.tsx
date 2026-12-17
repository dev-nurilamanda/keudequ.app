import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../lib/format';
import { paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatTime } from '../lib/reports';
import { colors, font } from '../theme';

/** Lebar kolom angka — dipakai juga oleh kepala tabel supaya rata. */
export const COLS = { modal: 64, jual: 64, untung: 58, gap: 6 } as const;

/** Satu baris tabel penjualan: nama (lebar penuh), lalu jam/cara bayar | Modal | Jual | Untung. */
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
      {/* Nama memakai lebar penuh: tidak berebut tempat dengan kolom angka. */}
      <Text style={[font(600, 15, fg), strike]} numberOfLines={2}>{saleTitle(sale.items)}</Text>
      <View style={styles.line}>
        <Text style={[font(500, 12, debt ? colors.debt : colors.muted), styles.sub]} numberOfLines={1}>{sub}</Text>
        <Num w={COLS.modal} style={[font(500, 14, fg), strike]} value={cost} />
        <Num w={COLS.jual} style={[font(600, 14, fg), strike]} value={sale.total} />
        <Num w={COLS.untung} style={[font(700, 14, profitColor), strike]} value={sale.profit} />
      </View>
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
  row: { gap: 4, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: colors.card },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: COLS.gap },
  sub: { flex: 1 },
  border: { borderTopWidth: 1, borderTopColor: colors.line },
});
