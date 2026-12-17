import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Card } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { COLS, SaleRow } from '../components/SaleRow';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { formatNumber, formatRupiah } from '../lib/format';
import { summarize, type Sale } from '../lib/ledger';
import type { SyncStatus } from '../lib/sync';
import { colors, font, radius, type } from '../theme';

const DATE_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

type Props = {
  sales: Sale[] | null;
  sync: SyncStatus;
  cartCount: number;
  toast: string;
  onStart: () => void;
  onOpenSale: (s: Sale) => void;
};

/** Layar utama: untung hari ini + tabel penjualan + tombol "Catat penjualan". */
export function SalesScreen({ sales, sync, cartCount, toast, onStart, onOpenSale }: Props) {
  const list = sales ?? [];
  const sum = summarize(list);

  return (
    <Screen
      title="Penjualan"
      aside={
        <>
          <Text style={font(500, 14, colors.muted)}>{DATE_FMT.format(new Date())}</Text>
          <SyncBadge status={sync} compact />
        </>
      }
    >
      <View style={styles.pad}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={font(500, 15, '#FFFFFF')}>Untung hari ini</Text>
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

      <View style={styles.tableHead}>
        <Text style={[type.tiny, styles.headName]}>{sum.count} transaksi</Text>
        <Text style={[styles.headCell, { width: COLS.modal }]}>Modal</Text>
        <Text style={[styles.headCell, { width: COLS.jual }]}>Jual</Text>
        <Text style={[styles.headCell, { width: COLS.untung }]}>Untung</Text>
      </View>

      {!sales ? (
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
              <Text style={font(700, 16)}>Belum ada penjualan hari ini</Text>
              <Text style={type.caption}>Ketuk "Catat penjualan", pilih produk, isi modal & harga jual, lalu simpan.</Text>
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
});
