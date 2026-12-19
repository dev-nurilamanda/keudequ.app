import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { setAdminTariff, type Business } from '../lib/business';
import { formatNumber } from '../lib/format';
import type { AdminTariff } from '../lib/transfer';
import { type } from '../theme';

type Draft = Record<keyof AdminTariff, string>;
const toDraft = (t: AdminTariff): Draft => ({
  small: String(t.small),
  smallMax: String(t.smallMax),
  mid: String(t.mid),
  midMax: String(t.midMax),
  high: String(t.high),
});

/** Pengaturan → Tarif admin Transfer & Tarik tunai (aturan bisnis milik pemilik, bukan kode). */
export function TariffSheet({ visible, business, onClose }: { visible: boolean; business: Business; onClose: () => void }) {
  const [d, setD] = useState<Draft>(toDraft(business.adminTariff));
  useEffect(() => {
    if (visible) setD(toDraft(business.adminTariff));
  }, [visible, business.adminTariff]);

  const set = (k: keyof AdminTariff) => (v: string) => setD((x) => ({ ...x, [k]: v }));
  const t: AdminTariff = {
    small: Number(d.small || 0),
    smallMax: Number(d.smallMax || 0),
    mid: Number(d.mid || 0),
    midMax: Number(d.midMax || 0),
    high: Number(d.high || 0),
  };

  const save = () => {
    if (!(t.midMax > 0)) return Alert.alert('Periksa lagi', 'Isi batas nominal besar.');
    if (t.smallMax > t.midMax) return Alert.alert('Periksa lagi', 'Batas e-wallet kecil harus lebih kecil dari batas nominal besar.');
    setAdminTariff(business.id, t).catch((e: Error) => Alert.alert('Gagal menyimpan tarif', e.message));
    onClose();
  };

  return (
    <Sheet visible={visible} title="Tarif admin" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} />}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.section, styles.title]}>E-wallet nominal kecil</Text>
        <Card>
          <FormRow label="Nominal di bawah">
            <MoneyInput value={d.smallMax} onChangeText={set('smallMax')} accessibilityLabel="Batas e-wallet kecil" />
          </FormRow>
          <Divider />
          <FormRow label="Admin">
            <MoneyInput value={d.small} onChangeText={set('small')} accessibilityLabel="Admin e-wallet kecil" />
          </FormRow>
        </Card>

        <Text style={[type.section, styles.title]}>Nominal biasa</Text>
        <Card>
          <FormRow label="Nominal di bawah">
            <MoneyInput value={d.midMax} onChangeText={set('midMax')} accessibilityLabel="Batas nominal besar" />
          </FormRow>
          <Divider />
          <FormRow label="Admin">
            <MoneyInput value={d.mid} onChangeText={set('mid')} accessibilityLabel="Admin nominal biasa" />
          </FormRow>
        </Card>

        <Text style={[type.section, styles.title]}>Nominal besar</Text>
        <Card>
          <FormRow label="Admin" sub={t.midMax ? `${formatNumber(t.midMax)} ke atas` : undefined}>
            <MoneyInput value={d.high} onChangeText={set('high')} accessibilityLabel="Admin nominal besar" />
          </FormRow>
        </Card>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
  title: { paddingHorizontal: 16, paddingTop: 8 },
});
