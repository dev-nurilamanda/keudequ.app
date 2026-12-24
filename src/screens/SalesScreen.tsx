import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { InfoLabel } from '../components/InfoTip';
import { PillButton } from '../components/PillButton';
import { SaleCard, SettlementCard } from '../components/SaleCard';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import type { Settlement } from '../lib/bon';
import { formatNumber, formatRupiah } from '../lib/format';
import { summarize, type Sale } from '../lib/ledger';
import { formatDay } from '../lib/reports';
import { calendarKey, dayKey, fromDayKey, shiftDay } from '../lib/day';
import type { SyncStatus } from '../lib/sync';
import { colors, font, radius, type } from '../theme';

const DATE_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

type Props = {
  /** Hari yang dilihat (yyyy-mm-dd) & hari ini. */
  day: string;
  today: string;
  onChangeDay: (day: string) => void;
  sales: Sale[] | null;
  /** Pelunasan hari itu: tampil di daftar, tidak dihitung sebagai penjualan. */
  settled: Settlement[];
  walletName: (id: string) => string;
  error: string | null;
  sync: SyncStatus;
  cartCount: number;
  toast: string;
  onStart: () => void;
  onSettle: () => void;
  onOpenSale: (saleId: string) => void;
};

type Row = { id: string; at: number } & ({ sale: Sale } | { pay: Settlement });

/** Baris "Transaksi": isi pertama daftar. Nomor 0 = kartu untung, jadi yang menempel nomor 1. */
const HEAD = { id: 'head', head: true as const };
const STICKY = [1];

/**
 * Layar utama: kartu untung + panel putih berisi kartu transaksi + tombol "Pelunasan" dan "Catat transaksi".
 * Judul dan tombol diam; kartu untung ikut naik, lalu baris "Transaksi" menempel di bawah judul.
 * ‹ › di kepala membuka hari lain (riwayat); penjualan baru selalu tercatat hari ini.
 */
export function SalesScreen({ day, today, onChangeDay, sales, settled, walletName, error, sync, cartCount, toast, onStart, onSettle, onOpenSale }: Props) {
  const list = error ? [] : (sales ?? []);
  const sum = summarize(list);
  const rows: Row[] = [
    ...list.map((sale) => ({ id: sale.id, at: sale.clientCreatedAt, sale })),
    ...(error || !sales ? [] : settled).map((pay) => ({ id: pay.id, at: pay.at, pay })),
  ].sort((a, b) => b.at - a.at);
  const isToday = day === today;
  const dayLabel = formatDay(day);
  const [scrolled, setScrolled] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const [heroHeight, setHeroHeight] = useState(0);
  useEffect(() => setScrolled(false), [day]); // daftar hari baru mulai dari atas

  // Ikut naik saat daftar digulir, supaya daftarnya dapat tempat (Nuril 24 Des).
  const hero = (
    <View style={styles.pad} onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <InfoLabel
            label={isToday ? 'Untung kotor hari ini' : `Untung kotor ${dayLabel}`}
            style={font(500, 14, '#FFFFFF')}
            color={colors.heroMuted}
            info="Harga jual dikurangi modal, diskon, dan biaya bank transfer. Belum dipotong Pengeluaran dan selisih laci. Untung bersihnya ada di Laporan."
          />
          <Text
            style={[font(800, 28, !sum.count ? colors.heroMuted : sum.profit < 0 ? '#FF8A80' : colors.mint), styles.tight]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatRupiah(sum.profit)}
          </Text>
        </View>
        <View style={styles.heroGrid}>
          <Stat label="Pendapatan" value={sum.revenue} />
          <Stat label="Modal" value={sum.cost} />
          <Stat label="Bon" value={sum.debt} />
        </View>
      </View>
    </View>
  );

  // Berhenti di bawah judul halaman saat daftar digulir. Latar abu hanya setinggi sudutnya:
  // menutup kartu yang lewat, tanpa garis samar di tepi dan di bawah baris ini.
  const head = (
    <View style={styles.sheetTop}>
      <View style={styles.corner} />
      <View style={[styles.panelHead, scrolled && styles.panelHeadLine]}>
        <View style={styles.panelTitleRow}>
          <Text style={font(700, 16)}>Transaksi</Text>
          <Text style={font(500, 13, colors.muted)} numberOfLines={1}>
            {DATE_FMT.format(fromDayKey(day))} · {sum.count}
          </Text>
        </View>
        {!isToday && (
          <Pressable onPress={() => onChangeDay(today)} hitSlop={8} style={styles.backToday} accessibilityRole="button">
            <Text style={font(600, 13, colors.profit)}>Kembali ke hari ini</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  return (
    <Screen
      title="Penjualan"
      aside={
        <>
          <DayNav day={day} isToday={isToday} onChange={onChangeDay} />
          <SyncBadge status={sync} compact quiet />
        </>
      }
    >
      <View style={styles.flex}>
        <FlatList
          key={day}
          data={[HEAD, ...rows]}
          keyExtractor={(s) => s.id}
          style={styles.flex}
          contentContainerStyle={styles.list}
          stickyHeaderIndices={STICKY}
          onScroll={(e) => {
            const y = heroHeight > 0 && e.nativeEvent.contentOffset.y > heroHeight;
            if (y !== scrolled) setScrolled(y);
          }}
          scrollEventThrottle={16}
          ListHeaderComponent={hero}
          renderItem={({ item }) =>
            'head' in item ? (
              head
            ) : (
              <View style={styles.sheet}>
                {'sale' in item ? (
                  <SaleCard sale={item.sale} onPress={() => onOpenSale(item.id)} />
                ) : (
                  <SettlementCard pay={item.pay} walletName={walletName} onPress={() => onOpenSale(item.pay.saleId)} />
                )}
              </View>
            )
          }
          ListFooterComponent={
            <View style={[styles.rest, { paddingBottom: barHeight + 18 }]}>
              {error ? (
                <View style={styles.center}>
                  <Text style={[font(700, 15, colors.loss), styles.centerText]}>Penjualan gagal dimuat</Text>
                  <Text style={[type.caption, styles.centerText]}>{error}</Text>
                </View>
              ) : !sales ? (
                <ActivityIndicator style={{ marginTop: 24 }} color={colors.ink} />
              ) : rows.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={[font(500, 15, colors.muted), styles.centerText]}>
                    {isToday ? 'Belum ada penjualan hari ini' : `Tidak ada penjualan pada ${dayLabel}`}
                  </Text>
                </View>
              ) : null}
            </View>
          }
          ListFooterComponentStyle={[styles.rest, styles.overlap]}
        />

        {/* Tombol di depan panel, berlatar putih supaya kartu tidak terlihat di selanya. */}
        <View style={styles.bottomBar} onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
          {toast ? (
            <Text style={[font(600, 13, colors.profit), styles.centerText]} accessibilityLiveRegion="polite">
              {toast}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <PillButton title="Pelunasan" variant="soft" onPress={onSettle} style={styles.settle} />
            <PillButton title={cartCount ? `Lanjutkan (${cartCount} barang)` : 'Catat transaksi'} onPress={onStart} style={styles.record} />
          </View>
        </View>
      </View>
    </Screen>
  );
}

/**
 * ‹ Jumat, 18 Des ›  — › mati di hari ini (tidak ada penjualan masa depan).
 * Ketuk tanggal → kalender Android untuk melompat ke tanggal mana pun (paling akhir hari ini).
 */
function DayNav({ day, isToday, onChange }: { day: string; isToday: boolean; onChange: (d: string) => void }) {
  return (
    <View style={styles.dayNav}>
      <Pressable onPress={() => onChange(shiftDay(day, -1))} hitSlop={10} accessibilityLabel="Hari sebelumnya">
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <Pressable
        onPress={() =>
          DateTimePickerAndroid.open({
            value: fromDayKey(day),
            mode: 'date',
            maximumDate: fromDayKey(dayKey()),
            onChange: (e, d) => {
              // Kalender memberi tanggal kalender; hari usaha bertanggal sama (mulai 04.00).
              if (e.type === 'set' && d) onChange(calendarKey(d));
            },
          })
        }
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${DATE_FMT.format(fromDayKey(day))}, ketuk untuk memilih tanggal`}
      >
        <Text style={[font(500, 13, colors.muted), styles.dateLink]} accessibilityLiveRegion="polite">
          {DATE_FMT.format(fromDayKey(day))}
        </Text>
      </Pressable>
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
      <Text style={font(500, 12.5, colors.heroMuted)}>{label}</Text>
      <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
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
  sheetTop: { backgroundColor: colors.card },
  corner: { position: 'absolute', top: 0, left: 0, right: 0, height: 36, backgroundColor: colors.background },
  panelHead: { backgroundColor: colors.card, borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingTop: 20, paddingHorizontal: 22, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: 'transparent' },
  panelHeadLine: { borderBottomColor: 'rgba(16,20,24,0.10)' },
  panelTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  list: { flexGrow: 1 },
  // Saling menindih 1 titik: pembulatan piksel tidak menyisakan garis abu di antara potongan.
  sheet: { backgroundColor: colors.card, marginTop: -1, paddingTop: 1 },
  rest: { flexGrow: 1, backgroundColor: colors.card },
  overlap: { marginTop: -1, paddingTop: 1 },
  center: { padding: 24, gap: 6 },
  centerText: { textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 10,
  },
  buttons: { flexDirection: 'row', gap: 10 },
  settle: { flex: 1, paddingHorizontal: 12 },
  record: { flex: 1.35, paddingHorizontal: 12 },
  dateLink: { textDecorationLine: 'underline', textDecorationColor: colors.line },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backToday: { alignSelf: 'flex-start' },
});
