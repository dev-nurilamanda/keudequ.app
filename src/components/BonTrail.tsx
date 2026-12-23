import { StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../lib/day';
import { bonTrail } from '../lib/bon';
import { formatNumber } from '../lib/format';
import type { Sale } from '../lib/ledger';
import { formatShortDay, formatTime } from '../lib/reports';
import type { Journal } from '../lib/wallets';
import { colors, font, type } from '../theme';
import { Card, Divider } from './Card';

/** Perjalanan bon (kartu piutang): dibuat → cicilan → sisa. Belum pernah dibayar = tidak ditampilkan. */
export function BonTrail({ sale, journals }: { sale: Sale; journals: Journal[] }) {
  const steps = bonTrail(sale, journals);
  if (steps.length < 2) return null;
  return (
    <>
      <Text style={[type.section, styles.section]}>Perjalanan bon</Text>
      <Card>
        <View style={styles.row}>
          <Text style={[font(600, 12.5, colors.muted), styles.flex]}>Kejadian</Text>
          <Text style={[font(600, 12.5, colors.muted), styles.num]}>Jumlah</Text>
          <Text style={[font(600, 12.5, colors.muted), styles.num]}>Sisa</Text>
        </View>
        {steps.map((s) => (
          <View key={s.id}>
            <Divider />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={font(600, 14)}>{s.label}</Text>
                <Text style={type.tiny}>{formatShortDay(dayKey(new Date(s.at)))} · {formatTime(s.at)}</Text>
              </View>
              <Text style={[font(600, 14), styles.num]} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(s.amount)}</Text>
              <Text style={[font(700, 14, s.left ? colors.debt : colors.profit), styles.num]} numberOfLines={1} adjustsFontSizeToFit>
                {s.left ? formatNumber(s.left) : 'Lunas'}
              </Text>
            </View>
          </View>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 11 },
  flex: { flex: 1 },
  num: { width: 84, textAlign: 'right' },
});
