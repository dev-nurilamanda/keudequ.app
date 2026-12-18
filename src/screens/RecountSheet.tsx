import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import type { Business } from '../lib/business';
import { formatNumber, formatRupiah } from '../lib/format';
import type { DayTotals, RecountPlan } from '../lib/recount';
import { applyRecountPlan, loadRecountPlan } from '../lib/recountRun';
import { formatDay } from '../lib/reports';
import type { SyncStatus } from '../lib/sync';
import { colors, font, type } from '../theme';

type Step = { s: 'idle' } | { s: 'loading' } | { s: 'preview'; plan: RecountPlan } | { s: 'saving'; plan: RecountPlan };

const dayText = (d: DayTotals | null) => (d ? `${formatRupiah(d.total)} · ${d.count} trx` : 'tidak ada');

/**
 * Pengaturan → Data → Hitung ulang dari transaksi (hanya pemilik).
 * Periksa dulu (pratinjau), tulis hanya setelah pemilik setuju.
 */
export function RecountSheet({
  visible,
  business,
  sync,
  onClose,
}: {
  visible: boolean;
  business: Business;
  sync: SyncStatus;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>({ s: 'idle' });
  useEffect(() => {
    if (visible) setStep({ s: 'idle' });
  }, [visible]);

  // Data yang belum terkirim tidak ikut terbaca dari server → hasil hitung ulang akan salah.
  const synced = sync.state === 'synced';

  const check = async () => {
    setStep({ s: 'loading' });
    try {
      setStep({ s: 'preview', plan: await loadRecountPlan(business.id) });
    } catch (e) {
      setStep({ s: 'idle' });
      Alert.alert('Gagal memeriksa', `Pastikan HP tersambung ke internet.\n\n${(e as Error).message}`);
    }
  };

  const apply = (plan: RecountPlan) => {
    const n = plan.products.length + plan.days.length;
    Alert.alert('Betulkan angka?', `${n} angka akan diganti dengan hasil hitung ulang. Catatan penjualan tidak diubah.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Betulkan',
        onPress: async () => {
          setStep({ s: 'saving', plan });
          try {
            await applyRecountPlan(business.id, plan);
            Alert.alert('Selesai', 'Terjual dan ringkasan harian sudah sesuai dengan catatan penjualan.');
            onClose();
          } catch (e) {
            setStep({ s: 'preview', plan });
            Alert.alert('Gagal menyimpan', (e as Error).message);
          }
        },
      },
    ]);
  };

  const plan = step.s === 'preview' || step.s === 'saving' ? step.plan : null;
  const fixes = plan ? plan.products.length + plan.days.length : 0;

  return (
    <BottomSheet visible={visible} title="Hitung ulang" onClose={onClose}>
      <Text style={[type.caption, styles.indent]}>
        Menyusun ulang angka Terjual tiap produk dan ringkasan harian Laporan dari catatan penjualan. Catatan penjualan
        dan stok tidak diubah. Kamu melihat perubahannya dulu sebelum disimpan.
      </Text>

      {!synced && (
        <Text style={[font(600, 12.5, colors.loss), styles.indent]}>
          Masih ada data yang belum terkirim. Tunggu sampai status "Semua tersimpan di server", lalu coba lagi.
        </Text>
      )}

      {plan && (
        <>
          <Text style={[type.tiny, styles.indent]}>Diperiksa dari {plan.sales} transaksi di server.</Text>
          {fixes === 0 ? (
            <Card style={styles.card}>
              <Text style={font(700, 14, colors.profit)}>Semua angka sudah cocok</Text>
              <Text style={type.caption}>Tidak ada yang perlu dibetulkan.</Text>
            </Card>
          ) : (
            <>
              {plan.products.length > 0 && (
                <>
                  <Text style={[type.section, styles.indent]}>Terjual</Text>
                  <Card>
                    {plan.products.map((p, i) => (
                      <View key={p.id}>
                        {i > 0 && <Divider />}
                        <View style={styles.row}>
                          <Text style={[type.body, styles.flex]} numberOfLines={2}>{p.name}</Text>
                          <Text style={type.bodyStrong}>
                            {formatNumber(p.from)} → {formatNumber(p.to)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </Card>
                </>
              )}
              {plan.days.length > 0 && (
                <>
                  <Text style={[type.section, styles.indent]}>Ringkasan harian</Text>
                  <Card>
                    {plan.days.map((d, i) => (
                      <View key={d.day}>
                        {i > 0 && <Divider />}
                        <View style={styles.dayRow}>
                          <Text style={type.bodyStrong}>{formatDay(d.day)}</Text>
                          <Text style={type.caption}>Sekarang: {dayText(d.from)}</Text>
                          <Text style={font(600, 13, colors.profit)}>
                            Menjadi: {dayText(d.to)} · untung {formatNumber(d.to.profit)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </Card>
                </>
              )}
            </>
          )}
        </>
      )}

      {plan && fixes > 0 ? (
        <PillButton
          title={step.s === 'saving' ? 'Menyimpan…' : `Betulkan ${fixes} angka`}
          onPress={() => apply(plan)}
          disabled={step.s === 'saving' || !synced}
        />
      ) : (
        <PillButton
          title={step.s === 'loading' ? 'Memeriksa…' : plan ? 'Periksa lagi' : 'Periksa angka'}
          variant={plan ? 'secondary' : 'primary'}
          onPress={check}
          disabled={step.s === 'loading' || !synced}
        />
      )}
      <View style={{ height: 8 }} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  indent: { paddingHorizontal: 4 },
  card: { padding: 16, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  dayRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
  flex: { flex: 1 },
});
