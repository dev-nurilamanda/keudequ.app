import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { InfoLabel } from '../components/InfoTip';
import { Card } from '../components/Card';
import { MonthPicker } from '../components/MonthPicker';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import type { Business } from '../lib/business';
import { PERIOD_LABEL, type Period } from '../lib/export';
import { dayKey } from '../lib/day';
import { exportBook, exportProducts, exportSales } from '../lib/exportFiles';
import { type } from '../theme';

const PERIODS: Period[] = ['thisMonth', 'lastMonth', 'all'];

const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const monthName = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return MONTH.format(new Date(y, m - 1, 1));
};

const askAnyway = (warnings: string[]) =>
  new Promise<boolean>((done) =>
    Alert.alert(
      'Periksa dulu',
      `${warnings.map((w) => `• ${w}`).join('\n')}\n\nOrang yang membaca laporan ini akan menanyakannya.`,
      [
        { text: 'Batal', style: 'cancel', onPress: () => done(false) },
        { text: 'Tetap ekspor', onPress: () => done(true) },
      ],
      { cancelable: true, onDismiss: () => done(false) },
    ),
  );

/** Pengaturan → Ekspor data: pembukuan sebulan (Excel), penjualan per periode & daftar produk (CSV). */
export function ExportSheet({ visible, business, isOwner, onClose }: { visible: boolean; business: Business; /** Pembukuan memuat modal dan ambil pribadi: hanya pemilik. */ isOwner: boolean; onClose: () => void }) {
  const [period, setPeriod] = useState<Period>('thisMonth');
  const [busy, setBusy] = useState<'book' | 'sales' | 'products' | null>(null);
  const thisMonth = dayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);

  const run = async (what: 'sales' | 'products') => {
    setBusy(what);
    try {
      const n =
        what === 'sales'
          ? await exportSales(business.id, business.name, period)
          : await exportProducts(business.id, business.name);
      if (!n) {
        Alert.alert(
          'Tidak ada data',
          what === 'sales' ? `Belum ada penjualan untuk "${PERIOD_LABEL[period]}".` : 'Belum ada produk.',
        );
      }
    } catch (e) {
      Alert.alert('Ekspor gagal', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const runBook = async () => {
    setBusy('book');
    try {
      if (!(await exportBook(business.id, business.name, month, askAnyway))) Alert.alert('Tidak ada data', `Belum ada jurnal di ${monthName(month)}.`);
    } catch (e) {
      Alert.alert('Ekspor gagal', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <BottomSheet visible={visible} title="Ekspor data" onClose={onClose}>
      {isOwner ? (
        <>
          <View style={[styles.indent, styles.line]}>
            <InfoLabel
              label="Pembukuan"
              style={type.section}
              info="Satu file Excel berisi Laba Rugi, Neraca, Neraca Saldo, dan Jurnal sebulan. Bisa dibuka di Excel atau Google Sheets. Nama pelanggan yang berutang tidak ikut. Butuh internet."
            />
            <MonthPicker month={month} last={thisMonth} onChange={setMonth} />
          </View>
          <Card style={styles.card}>
            <PillButton title={busy === 'book' ? 'Menyiapkan…' : `Ekspor pembukuan ${monthName(month)}`} onPress={runBook} disabled={busy !== null} />
          </Card>
        </>
      ) : null}

      <View style={styles.indent}>
        <InfoLabel
          label="Penjualan"
          style={type.section}
          info={'File CSV, bisa dibuka di Excel atau Google Sheets. Satu baris per barang; transaksi batal ikut dengan Status "Batal", jadi saring Status = "Sah" saat menjumlah.'}
        />
      </View>
      <Card style={styles.card}>
        <SegmentedControl
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }))}
          value={period}
          onChange={setPeriod}
        />
        <PillButton
          title={busy === 'sales' ? 'Menyiapkan…' : `Ekspor penjualan (${PERIOD_LABEL[period].toLowerCase()})`}
          onPress={() => run('sales')}
          disabled={busy !== null}
        />
      </Card>

      <Text style={[type.section, styles.indent]}>Produk</Text>
      <Card style={styles.card}>
        <PillButton
          title={busy === 'products' ? 'Menyiapkan…' : 'Ekspor produk'}
          variant="dark"
          onPress={() => run('products')}
          disabled={busy !== null}
        />
      </Card>
      <View style={{ height: 8 }} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  indent: { paddingHorizontal: 4 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { padding: 16, gap: 12 },
});
