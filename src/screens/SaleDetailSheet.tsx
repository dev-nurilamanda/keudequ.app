import { Alert, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { formatRupiah } from '../lib/format';
import { paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatDay, formatTime } from '../lib/reports';
import { setSaleVoided } from '../lib/sales';
import { colors, font } from '../theme';

type Props = {
  bizId: string;
  uid: string;
  sale: Sale | null;
  productExists: (id: string) => boolean;
  onClose: () => void;
  onDone: (message: string) => void;
};

/** Detail transaksi + Batalkan / Pulihkan (ADR-008). */
export function SaleDetailSheet({ bizId, uid, sale, productExists, onClose, onDone }: Props) {
  if (!sale) return <BottomSheet visible={false} title="" onClose={onClose}>{null}</BottomSheet>;

  const cost = saleCost(sale);
  const title = saleTitle(sale.items);
  const sources = [...new Set(sale.items.map((i) => i.source).filter(Boolean))].join(', ');

  const info: [string, string][] = [
    ...(sources ? [['Sumber modal', sources] as [string, string]] : []),
    ['Modal', formatRupiah(cost)],
    ['Harga jual', formatRupiah(sale.total)],
    [sale.profit < 0 ? 'Rugi' : 'Untung', formatRupiah(Math.abs(sale.profit))],
    ['Cara bayar', paymentLabel(sale)],
    ...(sale.paymentMethod === 'cash' && sale.change > 0
      ? ([
          ['Uang diterima', formatRupiah(sale.paid)],
          ['Kembalian', formatRupiah(sale.change)],
        ] as [string, string][])
      : []),
    ...(sale.note ? [['Catatan', sale.note] as [string, string]] : []),
  ];

  const toggle = () => {
    const run = () => {
      setSaleVoided(bizId, sale, !sale.voided, uid, productExists).catch((e: Error) =>
        Alert.alert('Server menolak perubahan', e.message),
      );
      onDone(`${title} ${sale.voided ? 'dipulihkan' : 'dibatalkan'}`);
    };
    if (sale.voided) return run();
    Alert.alert('Batalkan transaksi ini?', 'Stok dan hitungan hari itu dikembalikan. Kamu bisa memulihkannya lagi.', [
      { text: 'Jangan', style: 'cancel' },
      { text: 'Batalkan', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <BottomSheet
      visible
      title={title}
      subtitle={`Dicatat ${formatDay(sale.day)}, pukul ${formatTime(sale.clientCreatedAt)}${sale.pending ? ' · belum terkirim' : ''}`}
      onClose={onClose}
      footer={
        <PillButton
          title={sale.voided ? 'Pulihkan transaksi' : 'Batalkan transaksi'}
          variant={sale.voided ? 'success' : 'danger'}
          onPress={toggle}
        />
      }
    >
      {sale.items.length > 1 || sale.items[0]?.qty > 1 ? (
        <Card>
          {sale.items.map((it, i) => (
            <View key={`${it.productId}-${i}`}>
              {i ? <Divider /> : null}
              <View style={styles.row}>
                <Text style={[font(600, 14), styles.flex]} numberOfLines={2}>
                  {it.name} ×{it.qty}
                </Text>
                <Text style={font(600, 14)}>{formatRupiah(it.price * it.qty)}</Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        {info.map(([k, v], i) => (
          <View key={k}>
            {i ? <Divider /> : null}
            <View style={styles.row}>
              <Text style={font(500, 14, colors.muted)}>{k}</Text>
              <Text
                style={[
                  font(700, 14, k === 'Untung' ? colors.profit : k === 'Rugi' ? colors.loss : colors.ink),
                  styles.value,
                ]}
              >
                {v}
              </Text>
            </View>
          </View>
        ))}
      </Card>

      <Text style={[font(500, 12.5, colors.muted), styles.note]}>
        {sale.voided
          ? 'Transaksi ini dibatalkan dan tidak ikut dihitung.'
          : 'Salah catat? Batalkan, lalu catat ulang yang benar. Catatan yang batal tetap terlihat di daftar.'}
      </Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  value: { flexShrink: 1, textAlign: 'right' },
  note: { marginHorizontal: 12 },
});
