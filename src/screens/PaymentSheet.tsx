import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { changeDue, quickCash } from '../lib/cart';
import { formatRupiah, parseRupiah } from '../lib/format';
import { PAYMENT_LABEL, type PaymentMethod } from '../lib/sales';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  total: number;
  itemCount: number;
  onClose: () => void;
  onConfirm: (method: PaymentMethod, paid: number) => void;
};

export function PaymentSheet({ visible, total, itemCount, onClose, onConfirm }: Props) {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paidText, setPaidText] = useState('');

  useEffect(() => {
    if (visible) {
      setMethod('cash');
      setPaidText('');
    }
  }, [visible]);

  // Non-tunai selalu dianggap pas.
  const paid = method === 'cash' ? (paidText.trim() ? parseRupiah(paidText) : 0) : total;
  const change = changeDue(total, paid);
  const canPay = method !== 'cash' || change !== null;

  return (
    <Sheet
      visible={visible}
      title="Pembayaran"
      onClose={onClose}
      footer={
        <PillButton
          title={canPay ? `Selesaikan · ${formatRupiah(total)}` : 'Uang diterima kurang'}
          onPress={() => onConfirm(method, paid)}
          disabled={!canPay}
        />
      }
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.totalBox}>
          <Text style={styles.caption}>Total · {itemCount} item</Text>
          <Text style={styles.total}>{formatRupiah(total)}</Text>
        </View>

        <SegmentedControl<PaymentMethod>
          options={(['cash', 'transfer', 'qris'] as const).map((v) => ({ value: v, label: PAYMENT_LABEL[v] }))}
          value={method}
          onChange={setMethod}
        />

        {method === 'cash' ? (
          <>
            <TextField
              label="Uang diterima"
              placeholder="Rp"
              keyboardType="number-pad"
              value={paidText}
              onChangeText={setPaidText}
              hint={paidText.trim() ? formatRupiah(paid) : undefined}
            />
            <View style={styles.quick}>
              {quickCash(total).map((v) => (
                <Pressable key={v} onPress={() => setPaidText(String(v))} style={styles.quickBtn}>
                  <Text style={styles.quickText}>{v === total ? 'Uang pas' : formatRupiah(v)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.changeBox}>
              <Text style={styles.caption}>Kembalian</Text>
              <Text style={[styles.change, change === null && { color: colors.danger }]}>
                {change === null ? (paid ? `Kurang ${formatRupiah(total - paid)}` : '—') : formatRupiah(change)}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.note}>
            Pastikan dana {PAYMENT_LABEL[method]} sebesar {formatRupiah(total)} sudah masuk sebelum menyelesaikan.
          </Text>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.lg },
  totalBox: { alignItems: 'center', paddingVertical: spacing.md },
  caption: { ...typography.caption, color: colors.secondaryLabel },
  total: { fontSize: 40, fontWeight: '700', color: colors.label, marginTop: spacing.xs },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  quickText: { ...typography.body, fontWeight: '600', color: colors.primary },
  changeBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.separator,
  },
  change: { ...typography.title, color: colors.success },
  note: { ...typography.body, color: colors.secondaryLabel },
});
