import { Alert, StyleSheet, Text, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { BonTrail } from '../components/BonTrail';
import { PillButton } from '../components/PillButton';
import { formatRupiah } from '../lib/format';
import { owedOf, paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatShortDay, formatWhen, monthOf } from '../lib/reports';
import { closedBefore } from '../lib/closing';
import { dayKey } from '../lib/day';
import { settledFor } from '../lib/bon';
import { setSaleVoided } from '../lib/sales';
import { unsettleBon, useSettlements } from '../lib/walletStore';
import { colors, font } from '../theme';

type Props = {
  bizId: string;
  uid: string;
  sale: Sale | null;
  productExists: (id: string) => boolean;
  onClose: () => void;
  onDone: (message: string) => void;
};

export function SaleDetailSheet({ sale, ...rest }: Props) {
  return (
    <SheetModal visible={sale !== null} onClose={rest.onClose}>
      {sale ? <SaleDetailPanel sale={sale} {...rest} /> : null}
    </SheetModal>
  );
}

/** Detail transaksi + Batalkan / Pulihkan (ADR-008). Dipakai di Penjualan dan di dalam lembar Riwayat. */
export function SaleDetailPanel({ bizId, uid, sale, productExists, onClose, onDone }: Props & { sale: Sale }) {
  const debt = sale.paymentMethod === 'debt';
  const { journals: settlements, error: settleError } = useSettlements(bizId, debt);

  const cost = saleCost(sale);
  const title = saleTitle(sale.items);
  const sources = [...new Set(sale.items.map((i) => i.source).filter(Boolean))].join(', ');

  const settled = debt && settlements ? settledFor(settlements, sale.id) : 0;

  const left = owedOf(sale) - settled;
  const bonRow: [string, string][] =
    debt && settlements && !sale.voided ? [left <= 0 ? ['Bon', 'Lunas'] : ['Sisa bon', formatRupiah(left)]] : [];

  const t = sale.trx;
  const info: [string, string][] = t
    ? [
        ['Nominal', formatRupiah(t.nominal)],
        ['Admin', `${formatRupiah(t.admin)} · ${t.adminTo ? `terpisah, ke ${t.adminToName}` : t.cut ? 'dipotong' : 'ditambah'}`],
        [t.kind === 'transfer' ? 'Transfer dari' : 'Masuk ke', t.walletName],
        [t.kind === 'transfer' ? 'Tujuan' : 'Dari', t.platform],
        ...(sale.discount ? [['Diskon', `−${formatRupiah(sale.discount)}`] as [string, string]] : []),
        ['Biaya bank', formatRupiah(t.fee)],
        ...(debt ? [['Cara bayar', paymentLabel(sale)] as [string, string], ...bonRow] : []),
        [sale.profit < 0 ? 'Rugi' : 'Untung', formatRupiah(Math.abs(sale.profit))],
        ...(sale.note ? [[t.kind === 'transfer' ? 'Penerima' : 'Catatan', sale.note] as [string, string]] : []),
      ]
    : [
    ...(sources ? [['Sumber modal', sources] as [string, string]] : []),
    ['Modal', formatRupiah(cost)],
    ...(sale.discount
      ? ([
          ['Harga jual', formatRupiah(sale.total + sale.discount)],
          ['Diskon', `−${formatRupiah(sale.discount)}`],
          ['Dibayar', formatRupiah(sale.total)],
        ] as [string, string][])
      : [['Harga jual', formatRupiah(sale.total)] as [string, string]]),
    [sale.profit < 0 ? 'Rugi' : 'Untung', formatRupiah(Math.abs(sale.profit))],
    ['Cara bayar', paymentLabel(sale)],
    ...(sale.split
      ? ([
          ['Tunai', formatRupiah(sale.total - sale.split.amount)],
          [sale.split.name, formatRupiah(sale.split.amount)],
        ] as [string, string][])
      : []),
    ...bonRow,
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
    // Bon yang sudah menerima uang tidak boleh langsung dibatalkan: uangnya akan tertinggal tanpa asal.
    if (debt && !settlements) return Alert.alert('Tunggu sebentar', settleError ?? 'Data pelunasan bon belum dimuat.');
    if (settled > 0) {
      return Alert.alert(
        'Batalkan pelunasannya dulu',
        `Bon ini sudah menerima ${formatRupiah(settled)}. Pelunasan dibatalkan dulu, baru transaksinya.`,
        [
          { text: 'Jangan', style: 'cancel' },
          {
            text: 'Batalkan pelunasan',
            style: 'destructive',
            onPress: () =>
              unsettleBon(bizId, uid, sale.id, settlements ?? [], `${sale.debtor ?? ''} · ${title}`).catch((e: Error) =>
                Alert.alert('Server menolak perubahan', e.message),
              ),
          },
        ],
      );
    }
    Alert.alert(
      'Batalkan transaksi ini?',
      closedBefore(sale.day, dayKey())
        ? `Laporan ${monthOf(sale.day)} tidak berubah. Koreksinya masuk hari ini. Bisa dipulihkan lagi.`
        : t ? 'Saldo dompet dan hitungan hari itu dikembalikan. Bisa dipulihkan lagi.' : 'Stok dan hitungan hari itu dikembalikan. Bisa dipulihkan lagi.',
      [
      { text: 'Jangan', style: 'cancel' },
      { text: 'Batalkan', style: 'destructive', onPress: run },
      ],
    );
  };

  return (
    <SheetPanel
      title={title}
      subtitle={`Dicatat ${formatWhen(sale.clientCreatedAt)}${sale.pending ? ' · belum terkirim' : ''}`}
      onClose={onClose}
      footer={
        <PillButton
          title={sale.voided ? 'Pulihkan transaksi' : 'Batalkan transaksi'}
          variant={sale.voided ? 'success' : 'danger'}
          onPress={toggle}
        />
      }
    >
      {!t && (sale.items.length > 1 || sale.items[0]?.qty > 1) ? (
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

      {debt && settlements ? <BonTrail sale={sale} journals={settlements} /> : null}

      {sale.voided ? <Text style={[font(500, 12.5, colors.muted), styles.note]}>{sale.toggledOn && closedBefore(sale.day, sale.toggledOn) ? `Dibatalkan ${formatShortDay(sale.toggledOn)}. Laporan ${monthOf(sale.day)} tetap, koreksinya masuk ${monthOf(sale.toggledOn)}.` : 'Dibatalkan, tidak dihitung.'}</Text> : null}
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  value: { flexShrink: 1, textAlign: 'right' },
  note: { marginHorizontal: 12 },
});
