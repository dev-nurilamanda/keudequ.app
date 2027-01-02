import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { DayChoice } from '../components/DayChoice';
import { BonTrail } from '../components/BonTrail';
import { PillButton } from '../components/PillButton';
import { formatRupiah } from '../lib/format';
import { owedOf, paymentLabel, saleCost, saleTitle, type Sale } from '../lib/ledger';
import { formatDay, formatShortDay, formatWhen } from '../lib/reports';
import { dueText } from '../lib/due';
import { lastVoid } from '../lib/closing';
import { dayKey } from '../lib/day';
import { settledFor } from '../lib/bon';
import { setSaleVoided } from '../lib/sales';
import { unsettleBon, useDayLock, useSaleToggles, useSettlements } from '../lib/walletStore';
import { colors, font } from '../theme';

/** Penjualan batal yang akan dicatat gantinya. `late` = batalnya masuk hari ini. */
export type Replace = { id: string; title: string; total: number; day: string; late: boolean };

type Props = {
  bizId: string;
  uid: string;
  sale: Sale | null;
  productExists: (id: string) => boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  onReplace: (r: Replace) => void;
};

export function SaleDetailSheet({ sale, ...rest }: Props) {
  return (
    <SheetModal visible={sale !== null} onClose={rest.onClose}>
      {sale ? <SaleDetailPanel sale={sale} {...rest} /> : null}
    </SheetModal>
  );
}

/** Detail transaksi + Batalkan / Pulihkan (ADR-008). Dipakai di Penjualan dan di dalam lembar Riwayat. */
export function SaleDetailPanel({ bizId, uid, sale, productExists, onClose, onDone, onReplace }: Props & { sale: Sale }) {
  const debt = sale.paymentMethod === 'debt';
  const { journals: settlements, error: settleError } = useSettlements(bizId, debt);

  const today = dayKey();
  const past = sale.day < today;
  const lock = useDayLock(bizId, past ? sale.day : null);
  const toggles = useSaleToggles(bizId, sale.voided ? sale.id : null);
  const voided = toggles ? lastVoid(toggles, sale.day) : null;
  // Membatalkan penjualan hari lain: pilih dulu masuk ke hari mana.
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const into = lock === 'open' ? (picked ?? sale.day) : today;

  const cost = saleCost(sale);
  const title = saleTitle(sale.items);
  const sources = [...new Set(sale.items.map((i) => i.source).filter(Boolean))].join(', ');

  const settled = debt && settlements ? settledFor(settlements, sale.id) : 0;

  const left = owedOf(sale) - settled;
  const owing = debt && !!settlements && !sale.voided;
  const bonRow: [string, string][] = [
    ...(owing ? [(left <= 0 ? ['Bon', 'Lunas'] : ['Sisa bon', formatRupiah(left)]) as [string, string]] : []),
    ...(debt && sale.due ? [['Jatuh tempo', `${formatDay(sale.due)}${owing && left > 0 ? ` · ${dueText(today, sale.due)}` : ''}`] as [string, string]] : []),
  ];

  const t = sale.trx;
  const info: [string, string][] = t
    ? [
        ['Nominal', formatRupiah(t.nominal)],
        ['Admin', `${formatRupiah(t.admin)} · ${t.adminTo ? `terpisah, ke ${t.adminToName}` : t.cut ? 'dipotong' : 'ditambah'}`],
        [t.kind === 'transfer' ? 'Transfer dari' : 'Masuk ke', t.walletName],
        [t.kind === 'transfer' ? 'Tujuan' : 'Dari', t.platform],
        ...(sale.discount ? [['Diskon', `−${formatRupiah(sale.discount)}`] as [string, string]] : []),
        ['Biaya bank', formatRupiah(t.fee)],
        ...(t.cashback ? [['Cashback', `+${formatRupiah(t.cashback)}`] as [string, string]] : []),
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

  const replace = (late: boolean) => onReplace({ id: sale.id, title, total: sale.total, day: sale.day, late });
  const run = (onSaleDay: boolean) => {
    setSaleVoided(bizId, sale, !sale.voided, uid, productExists, onSaleDay).catch((e: Error) =>
      Alert.alert('Server menolak perubahan', e.message),
    );
    onDone(`${title} ${sale.voided ? 'dipulihkan' : 'dibatalkan'}`);
    if (sale.voided) return;
    Alert.alert('Sudah dibatalkan', 'Mau catat gantinya sekarang? Boleh juga nanti, dari transaksi yang dibatalkan ini.', [
      { text: 'Tidak', style: 'cancel' },
      { text: 'Catat gantinya', onPress: () => replace(past && !onSaleDay) },
    ]);
  };

  const toggle = () => {
    // Pulih masuk ke tempat batalnya dulu, supaya keduanya saling menghapus.
    if (sale.voided) {
      if (past && sale.journal?.length && !toggles) return Alert.alert('Tunggu sebentar', 'Data pembatalannya belum dimuat.');
      if (past && !voided?.late && lock === 'unsure') return Alert.alert('Belum bisa dipulihkan', 'Sambungkan internet dulu, lalu coba lagi.');
      return run(!voided?.late && lock === 'open');
    }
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
    if (past) return setAsking(true);
    Alert.alert('Batalkan transaksi ini?', t ? 'Saldo dompet dan hitungan hari ini dikembalikan. Bisa dipulihkan lagi.' : 'Stok dan hitungan hari ini dikembalikan. Bisa dipulihkan lagi.', [
      { text: 'Jangan', style: 'cancel' },
      { text: 'Batalkan', style: 'destructive', onPress: () => run(true) },
    ]);
  };

  if (asking && !sale.voided)
    return (
      <SheetPanel key="day" title="Batalkan transaksi" subtitle={`${title} · ${formatRupiah(sale.total)}`} onClose={onClose} onBack={() => setAsking(false)} footer={<PillButton title="Batalkan transaksi" variant="danger" onPress={() => run(into === sale.day)} />}>
        <DayChoice
          title="Batalnya masuk ke hari apa?"
          day={sale.day}
          today={today}
          value={into}
          onChange={setPicked}
          lock={lock}
          hints={{ day: 'Salah catat: seperti tidak pernah terjadi', today: 'Uang dikembalikan ke pelanggan hari ini' }}
        />
      </SheetPanel>
    );

  return (
    <SheetPanel
      title={title}
      subtitle={`Dicatat ${formatWhen(sale.recordedAt ?? sale.clientCreatedAt)}${sale.recordedAt ? `, masuk ${formatShortDay(sale.day)}` : ''}${sale.pending ? ' · belum terkirim' : ''}`}
      onClose={onClose}
      footer={
        sale.voided ? (
          <View style={styles.buttons}>
            <PillButton title="Catat gantinya" onPress={() => { onClose(); replace(!!voided?.late); }} />
            <PillButton title="Pulihkan transaksi" variant="secondary" onPress={toggle} />
          </View>
        ) : (
          <PillButton title="Batalkan transaksi" variant="danger" onPress={toggle} />
        )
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

      {sale.voided ? <Text style={[font(500, 12.5, colors.muted), styles.note]}>{voided?.late ? `Dibatalkan ${formatShortDay(voided.day)}. Laporan ${formatShortDay(sale.day)} tetap, koreksinya masuk ${formatShortDay(voided.day)}.` : 'Dibatalkan, tidak dihitung.'}</Text> : null}
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  value: { flexShrink: 1, textAlign: 'right' },
  note: { marginHorizontal: 12 },
  buttons: { gap: 8 },
});
