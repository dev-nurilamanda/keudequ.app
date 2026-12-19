import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { InfoLabel } from '../components/InfoTip';
import { Card } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import type { Business } from '../lib/business';
import { PERIOD_LABEL, type Period } from '../lib/export';
import { exportProducts, exportSales } from '../lib/exportFiles';
import { type } from '../theme';

const PERIODS: Period[] = ['thisMonth', 'lastMonth', 'all'];

/** Pengaturan → Ekspor data: penjualan per periode & daftar produk, sebagai file CSV. */
export function ExportSheet({ visible, business, onClose }: { visible: boolean; business: Business; onClose: () => void }) {
  const [period, setPeriod] = useState<Period>('thisMonth');
  const [busy, setBusy] = useState<'sales' | 'products' | null>(null);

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

  return (
    <BottomSheet visible={visible} title="Ekspor data" onClose={onClose}>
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
  card: { padding: 16, gap: 12 },
});
