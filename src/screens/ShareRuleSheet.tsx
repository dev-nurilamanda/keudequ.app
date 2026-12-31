import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { SHARE_PARTS, ShareBar, ShareRow } from '../components/ShareBar';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { WalletSelect } from '../components/WalletSelect';
import { setProfitShare, type Business } from '../lib/business';
import { dayKey, shiftMonth } from '../lib/day';
import { changePercents, percentsFor, samePercents, shareTotal } from '../lib/profitShare';
import { monthOf } from '../lib/reports';
import { isReserve, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';

/** Lainnya → Pembagian laba (pemilik). Hanya aturannya; mencatatnya di Laporan → Bulan. */
export function ShareRuleSheet({ visible, business, wallets, onClose }: { visible: boolean; business: Business; wallets: Wallet[] | null; onClose: () => void }) {
  const month = dayKey().slice(0, 7);
  const next = shiftMonth(month, 1);
  const saved = business.profitShare;
  // Yang diatur di sini selalu persen bulan depan; bulan ini tetap (lihat changePercents).
  const [rule, setRule] = useState({ ...saved, ...percentsFor(saved, next) });
  useEffect(() => {
    if (visible) setRule({ ...saved, ...percentsFor(saved, next) });
  }, [visible, saved, next]);
  const now = percentsFor(saved, month);

  const total = shareTotal(rule);
  const places = (wallets ?? []).filter(isReserve);
  const save = () => {
    if (total !== 100) return Alert.alert('Belum 100%', `Jumlahnya sekarang ${total}%. Atur sampai pas 100%.`);
    setProfitShare(business.id, { ...changePercents(saved, rule, month), reserveTo: rule.reserveTo, cap: rule.cap }).catch((e: Error) => Alert.alert('Gagal menyimpan pembagian laba', e.message));
    onClose();
  };

  return (
    <Sheet visible={visible} title="Pembagian laba" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} />}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <ShareBar value={rule} />
          {SHARE_PARTS.map((p) => (
            <ShareRow key={p.key} part={p} sub={rule[p.key] === now[p.key] ? p.hint : `${monthOf(month)} ${now[p.key]}%`}>
              <Stepper value={rule[p.key]} onChange={(n) => setRule({ ...rule, [p.key]: n })} min={0} max={100} step={5} unit="%" name={p.label} />
            </ShareRow>
          ))}
          <Divider inset={0} />
          <View style={styles.total}>
            <Text style={[font(600, 14.5), styles.flex]}>Jumlah</Text>
            <Text style={font(800, 15.5, total === 100 ? colors.profit : colors.loss)}>
              {total === 100 ? '100% ✓' : total < 100 ? `${total}%, kurang ${100 - total}%` : `${total}%, lebih ${total - 100}%`}
            </Text>
          </View>
        </Card>
        {samePercents(rule, now) ? null : (
          <Text style={[font(500, 13, colors.muted), styles.note]}>
            {monthOf(month)} tetap {now.capital} / {now.personal} / {now.reserve}. <Text style={font(700, 13, colors.profit)}>Yang baru berlaku mulai 1 {monthOf(next)}.</Text>
          </Text>
        )}
        <Card>
          {places.length ? (
            <WalletSelect label="Cadangan di" wallets={places} value={rule.reserveTo} onChange={(reserveTo) => setRule({ ...rule, reserveTo })} />
          ) : (
            <Text style={[font(500, 13.5, colors.muted), styles.empty]}>Belum ada dompet untuk cadangan. Buat di tab Dompet, jenis Bank atau E-wallet.</Text>
          )}
          <Divider />
          <FormRow label="Batas cadangan" info="Kalau saldo dompet cadangan sudah mencapai batas ini, bagiannya menjadi modal. Kosong = tanpa batas. Pakai dompet khusus supaya saldonya tidak tercampur uang jualan.">
            <MoneyInput value={rule.cap ? String(rule.cap) : ''} onChangeText={(t) => setRule({ ...rule, cap: Number(t || 0) })} accessibilityLabel="Batas cadangan" />
          </FormRow>
        </Card>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 12, paddingBottom: 24 },
  card: { padding: 16, gap: 12 },
  total: { flexDirection: 'row', alignItems: 'center' },
  empty: { padding: 16 },
  note: { paddingHorizontal: 16 },
});
