import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { COLS, SaleRow } from '../components/SaleRow';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { formatNumber, formatRupiah } from '../lib/format';
import { countText, summarize, type Sale } from '../lib/ledger';
import { formatDay } from '../lib/reports';
import { fromDayKey, shiftDay } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { colors, font, radius, type } from '../theme';

const DATE_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

type Props = {
  /** Hari yang dilihat (yyyy-mm-dd) & hari ini. */
  day: string;
  today: string;
  onChangeDay: (day: string) => void;
  sales: Sale[] | null;
  error: string | null;
  sync: SyncStatus;
  cartCount: number;
  toast: string;
  onStart: () => void;
  onOpenSale: (s: Sale) => void;
};

/**
 * Layar utama: untung per hari + tabel penjualan + tombol "Catat penjualan".
 * ‹ › di kepala membuka hari lain (riwayat); penjualan baru selalu tercatat hari ini.
 */
export function SalesScreen({ day, today, onChangeDay, sales, error, sync, cartCount, toast, onStart, onOpenSale }: Props) {
  const list = sales ?? [];
  const sum = summarize(list);
  const isToday = day === today;
  const dayLabel = formatDay(day);

  return (
    <Screen
      title="Penjualan"
      aside={
        <>
          <DayNav day={day} isToday={isToday} onChange={onChangeDay} />
          <SyncBadge status={sync} compact />
        </>
      }
    >
      <View style={styles.pad}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={font(500, 15, '#FFFFFF')}>{isToday ? 'Untung hari ini' : `Untung ${dayLabel}`}</Text>
            <Text
              style={[font(800, 28, sum.profit < 0 ? '#FF8A80' : colors.mint), styles.tight]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatRupiah(sum.profit)}
            </Text>
          </View>
          <View style={styles.heroGrid}>
            <Stat label="Pendapatan" value={sum.revenue} />
            <Stat label="Modal" value={sum.cost} />
            <Stat label="Masih utang" value={sum.debt} />
          </View>
        </View>
      </View>

      {!isToday && (
        <Pressable onPress={() => onChangeDay(today)} hitSlop={8} style={styles.backToday} accessibilityRole="button">
          <Text style={font(600, 14, colors.profit)}>Kembali ke hari ini</Text>
        </Pressable>
      )}

      <View style={styles.tableHead}>
        <Text style={[type.tiny, styles.headName]}>{countText(sum.count, list.length - sum.count)}</Text>
        <Text style={[styles.headCell, { width: COLS.modal }]}>Modal</Text>
        <Text style={[styles.headCell, { width: COLS.jual }]}>Jual</Text>
        <Text style={[styles.headCell, { width: COLS.untung }]}>Untung</Text>
      </View>

      {error ? (
        <Card style={[styles.empty, styles.mx]}>
          <Text style={font(700, 16, colors.loss)}>Penjualan gagal dimuat</Text>
          <Text style={type.caption}>{error}</Text>
        </Card>
      ) : !sales ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.ink} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(s) => s.id}
          style={styles.flex}
          contentContainerStyle={styles.list}
          renderItem={({ item, index }) => (
            <View
              style={[
                index === 0 && styles.top,
                index === list.length - 1 && styles.bottom,
                { overflow: 'hidden' },
              ]}
            >
              <SaleRow sale={item} first={index === 0} onPress={() => onOpenSale(item)} />
            </View>
          )}
          ListEmptyComponent={
            <Card style={styles.empty}>
              <Text style={font(700, 16)}>{isToday ? 'Belum ada penjualan hari ini' : `Tidak ada penjualan pada ${dayLabel}`}</Text>
              <Text style={type.caption}>
                {isToday
                  ? 'Ketuk "Catat penjualan", pilih produk, isi modal & harga jual, lalu simpan.'
                  : 'Ketuk ‹ atau › di atas untuk melihat hari lain.'}
              </Text>
            </Card>
          }
        />
      )}

      <View style={styles.bottomBar}>
        {toast ? (
          <Text style={[font(600, 14, colors.profit), styles.center]} accessibilityLiveRegion="polite">
            {toast}
          </Text>
        ) : null}
        <PillButton
          title={cartCount ? `Lanjutkan penjualan (${cartCount} barang)` : 'Catat penjualan'}
          onPress={onStart}
        />
      </View>
    </Screen>
  );
}

/** ‹ Jumat, 18 Des ›  — › mati di hari ini (tidak ada penjualan masa depan). */
function DayNav({ day, isToday, onChange }: { day: string; isToday: boolean; onChange: (d: string) => void }) {
  return (
    <View style={styles.dayNav}>
      <Pressable onPress={() => onChange(shiftDay(day, -1))} hitSlop={10} accessibilityLabel="Hari sebelumnya">
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <Text style={font(500, 14, colors.muted)} accessibilityLiveRegion="polite">
        {DATE_FMT.format(fromDayKey(day))}
      </Text>
      <Pressable
        onPress={() => onChange(shiftDay(day, 1))}
        disabled={isToday}
        hitSlop={10}
        accessibilityLabel="Hari berikutnya"
        accessibilityState={{ disabled: isToday }}
      >
        <Ionicons name="chevron-forward" size={20} color={isToday ? colors.line : colors.ink} />
      </Pressable>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.flex}>
      <Text style={font(500, 13, colors.heroMuted)}>{label}</Text>
      <Text style={font(700, 16, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingBottom: 14 },
  hero: { borderRadius: radius.card, backgroundColor: colors.ink, paddingVertical: 18, paddingHorizontal: 20, gap: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  tight: { letterSpacing: -0.5, flexShrink: 1 },
  heroGrid: { flexDirection: 'row', gap: 12 },
  tableHead: { flexDirection: 'row', gap: COLS.gap, paddingHorizontal: 32, paddingBottom: 8 },
  headName: { flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold' },
  headCell: { ...font(600, 12, colors.muted), textAlign: 'right' },
  list: { paddingHorizontal: 16, paddingBottom: 12 },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  empty: { padding: 20, gap: 6 },
  bottomBar: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 10 },
  center: { textAlign: 'center' },
  mx: { marginHorizontal: 16 },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backToday: { alignSelf: 'flex-start', paddingHorizontal: 32, paddingBottom: 10 },
});
