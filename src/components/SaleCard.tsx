import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import type { Settlement } from '../lib/bon';
import { formatNumber } from '../lib/format';
import { paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatShortDay, formatTime, listTime } from '../lib/reports';
import { CASH_WALLET } from '../lib/wallets';
import { colors, font } from '../theme';

const CARD = '#F1F3F4';
/** Bon belum lunas: satu-satunya kartu berwarna, supaya langsung terlihat (Nuril 28 Des). */
const DEBT_CARD = '#FFF0D4';
const DEBT_PRESSED = '#FFE3B0';
const RULE = 'rgba(16,20,24,0.10)';

/**
 * Satu transaksi = baris keterangan (jam | cara bayar) + kartu (nama, lalu Modal/Jual/Untung).
 * Ketuk kartu → detail. Nama orang berutang hanya tampil di detail.
 */
export const SaleCard = memo(function SaleCard({ sale, late, paid, onOpen }: { sale: Sale; /** Batalnya masuk hari lain: penjualan ini tetap dihitung di harinya. */ late?: boolean; /** Bon ini sudah lunas (lihat paidBonIds). */ paid?: boolean; onOpen: (saleId: string) => void }) {
  const off = sale.voided;
  const bon = sale.paymentMethod === 'debt' && !off;
  const debt = bon && !paid;
  const loss = sale.profit < 0;
  const title = saleTitle(sale.items);
  const cost = saleCost(sale);
  const pending = sale.pending ? ' · belum terkirim' : '';
  const strike = off ? styles.strike : null;
  const ink = off ? colors.faint : colors.ink;
  const profitColor = off ? colors.faint : loss ? colors.loss : colors.profit;
  // Transfer / Tarik tunai: dompet yang dipakai, dan kolom Biaya bank / Admin (bukan Modal / Jual).
  const trx = sale.trx;
  const method = off ? (late && sale.toggledOn ? `Batal ${formatShortDay(sale.toggledOn)}` : 'Dibatalkan') : bon ? 'Lunas' : trx ? trx.walletName : paymentLabel({ ...sale, debtor: undefined });

  return (
    <View style={styles.item}>
      <View style={styles.meta}>
        <Text style={styles.metaText}>{listTime(sale.clientCreatedAt, sale.recordedAt)}</Text>
        <View style={styles.metaRight}>
          {debt ? (
            <View style={styles.debt}>
              <Text style={font(700, 12, '#7A4100')}>Utang</Text>
            </View>
          ) : (
            <Text style={bon ? font(700, 12.5, colors.profit) : styles.metaText}>{method}</Text>
          )}
          {pending ? <Text style={styles.metaText}>{debt ? pending.slice(3) : pending}</Text> : null}
        </View>
      </View>

      <Pressable
        onPress={() => onOpen(sale.id)}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${listTime(sale.clientCreatedAt, sale.recordedAt)}, ${debt ? 'Utang' : method}${pending}, ${trx ? (trx.cashback ? 'pendapatan' : 'admin') : 'jual'} ${formatNumber(sale.total)}, ${loss ? 'rugi' : 'untung'} ${formatNumber(Math.abs(sale.profit))}`}
        style={({ pressed }) => [styles.card, debt && styles.debtCard, pressed && { backgroundColor: debt ? DEBT_PRESSED : colors.pressed }]}
      >
        <Text style={[font(600, 15, ink), strike]} numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.rule} />
        <View style={styles.cols}>
          <Col label={trx ? 'Biaya' : 'Modal'} value={cost} color={ink} strike={off} />
          <Col label={trx ? (trx.cashback ? 'Pendapatan' : 'Admin') : 'Jual'} value={sale.total} color={ink} strike={off} />
          <Col label={loss ? 'Rugi' : 'Untung'} value={sale.profit} color={profitColor} strike={off} />
        </View>
      </Pressable>
    </View>
  );
});

/** Pelunasan bon di daftar Penjualan (docs/design/sisa-bon/draf.png). Ketuk → detail bonnya. */
export const SettlementCard = memo(function SettlementCard({ pay, walletName, onOpen }: { pay: Settlement; walletName: (id: string) => string; onOpen: (saleId: string) => void }) {
  const undo = pay.amount < 0;
  const title = `${undo ? 'Batal: ' : ''}Pelunasan ${pay.name}`;
  const into = pay.walletIds.map((id) => (id === CASH_WALLET ? 'Tunai' : walletName(id))).join(', ');
  const paid = undo ? 'Dikembalikan' : 'Dibayar';
  return (
    <View style={styles.item}>
      <View style={styles.meta}>
        <Text style={styles.metaText}>{formatTime(pay.at)}</Text>
        <Text style={[styles.metaText, styles.metaRight]} numberOfLines={1}>
          {into}
          {pay.pending ? ' · belum terkirim' : ''}
        </Text>
      </View>
      <Pressable
        onPress={() => onOpen(pay.saleId)}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${pay.item}, ${formatTime(pay.at)}, ${into}, ${paid} ${formatNumber(Math.abs(pay.amount))}${pay.left === null ? '' : `, sisa bon ${formatNumber(pay.left)}`}`}
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.pressed }]}
      >
        <Text style={font(600, 15)} numberOfLines={1}>{title}</Text>
        <Text style={font(500, 12.5, colors.muted)} numberOfLines={1}>{pay.item}</Text>
        <View style={styles.rule} />
        <View style={styles.cols}>
          <Col label={paid} value={Math.abs(pay.amount)} color={undo ? colors.loss : colors.profit} strike={false} />
          {pay.left === null ? null : <Col label="Sisa bon" value={pay.left} color={pay.left ? colors.debt : colors.profit} strike={false} />}
          <View style={styles.col} />
        </View>
      </Pressable>
    </View>
  );
});

function Col({ label, value, color, strike }: { label: string; value: number; color: string; strike: boolean }) {
  return (
    <View style={styles.col}>
      <Text style={font(500, 12, colors.muted)} numberOfLines={1}>
        {label}
      </Text>
      {/* Angka jutaan di font HP terbesar: mengecil, tidak terpotong. Yang pendek selalu muat; mengukurnya memberatkan gulir. */}
      <Text
        style={[font(600, 15, color), strike && styles.strike]}
        numberOfLines={1}
        adjustsFontSizeToFit={formatNumber(value).length > 7}
        minimumFontScale={0.5}
      >
        {formatNumber(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { marginHorizontal: 16, marginTop: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginBottom: 7, gap: 12 },
  metaRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  metaText: font(500, 12.5, colors.muted),
  debt: { backgroundColor: '#FFEBC7', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2, marginRight: 4 },
  card: { backgroundColor: CARD, borderRadius: 26, paddingTop: 15, paddingHorizontal: 18, paddingBottom: 14 },
  debtCard: { backgroundColor: DEBT_CARD },
  rule: { height: 1, backgroundColor: RULE, marginTop: 12, marginBottom: 11 },
  cols: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, alignItems: 'flex-start' },
  strike: { textDecorationLine: 'line-through' },
});
