import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { DayPicker } from '../components/DayPicker';
import { CalculatorButton } from '../components/CalculatorButton';
import { InfoLabel } from '../components/InfoTip';
import { PillButton } from '../components/PillButton';
import { PolaHeader } from '../components/PolaHeader';
import { SaleCard, SettlementCard } from '../components/SaleCard';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import type { Settlement } from '../lib/bon';
import { formatNumber, formatRupiah } from '../lib/format';
import { countText, summarize, type Sale } from '../lib/ledger';
import { formatDay } from '../lib/reports';
import type { SyncStatus } from '../lib/sync';
import { colors, font, type } from '../theme';

type Props = {
  /** Hari yang dilihat (yyyy-mm-dd) & hari ini. */
  day: string;
  today: string;
  onChangeDay: (day: string) => void;
  sales: Sale[] | null;
  /** Status batal menurut bukunya (closing.ts): dihitung untuk kepala, sama dengan Laporan. */
  booked: Sale[] | null;
  /** Pelunasan hari itu: tampil di daftar, tidak dihitung sebagai penjualan. */
  settled: Settlement[];
  /** Bon yang sudah lunas: kartunya tidak kuning lagi. */
  paidBons: Set<string>;
  walletName: (id: string) => string;
  error: string | null;
  sync: SyncStatus;
  cartCount: number;
  toast: string;
  onStart: () => void;
  onSettle: () => void;
  /** Kalkulator kembalian; `held` = hitungan yang belum dicatat. */
  onCalc: () => void;
  held: number;
  onOpenSale: (saleId: string) => void;
};

type Row = { id: string; at: number } & ({ sale: Sale } | { pay: Settlement });

/** Baris "Transaksi": isi pertama daftar. Nomor 0 = untung, jadi yang menempel nomor 1. */
const HEAD = { id: 'head', head: true as const };
const STICKY = [1];

/**
 * Layar utama: kepala hitam berisi untung + panel putih berisi kartu transaksi + tombol "Pelunasan" dan "Catat transaksi".
 * Judul dan tombol diam; untungnya ikut naik, lalu baris "Transaksi" menempel di bawah judul.
 * ‹ › di kepala membuka hari lain (riwayat); penjualan baru selalu tercatat hari ini.
 */
export const SalesScreen = memo(function SalesScreen({ day, today, onChangeDay, sales, booked, settled, paidBons, walletName, error, sync, cartCount, toast, onStart, onSettle, onCalc, held, onOpenSale }: Props) {
  const { sum, rows, counted } = useMemo(() => {
    const list = error ? [] : (sales ?? []);
    const all: Row[] = [
      ...list.map((sale) => ({ id: sale.id, at: sale.clientCreatedAt, sale })),
      ...(error || !sales ? [] : settled).map((pay) => ({ id: pay.id, at: pay.at, pay })),
    ];
    return { sum: summarize(error ? [] : (booked ?? [])), counted: new Set((booked ?? []).filter((s) => !s.voided).map((s) => s.id)), rows: all.sort((a, b) => b.at - a.at) };
  }, [sales, booked, settled, error]);
  // Tetap sama selama isinya sama: daftar tidak menghitung ulang semua kartunya.
  const data = useMemo(() => [HEAD, ...rows], [rows]);
  const card = useCallback(
    (item: Row) => (
      <View style={styles.sheet}>
        {'sale' in item ? (
          <SaleCard sale={item.sale} late={item.sale.voided && counted.has(item.id)} paid={paidBons.has(item.id)} onOpen={onOpenSale} />
        ) : (
          <SettlementCard pay={item.pay} walletName={walletName} onOpen={onOpenSale} />
        )}
      </View>
    ),
    [counted, paidBons, walletName, onOpenSale],
  );
  const isToday = day === today;
  const dayLabel = formatDay(day);
  const [scrolled, setScrolled] = useState(false);
  const [heroHeight, setHeroHeight] = useState(0);
  // Jarak daftar dari tepi atas layar, supaya pola di sudut panel sejajar dengan pola kepala.
  const listBox = useRef<ComponentRef<typeof View>>(null);
  const [listTop, setListTop] = useState(0);
  useEffect(() => setScrolled(false), [day]); // daftar hari baru mulai dari atas

  // Ikut naik saat daftar digulir, supaya daftarnya dapat tempat (Nuril 24 Des).
  const hero = (
    <View style={styles.hero} onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}>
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
        <Stat
          label="Bon"
          value={sum.debt}
          info={`Bon yang dibuat ${isToday ? 'hari ini' : dayLabel}, walau sebagian atau semuanya sudah dibayar. Sisa bon yang belum dibayar dari semua hari ada di Laporan.`}
        />
      </View>
    </View>
  );

  // Berhenti di bawah judul halaman saat daftar digulir. Selama ikut bergulir, sudutnya tembus ke pola kepala.
  // Setelah menempel, latar hitam setinggi sudutnya menutup kartu yang lewat, dengan pola di tempat yang sama.
  const head = (
    <View>
      {scrolled ? (
        <View style={styles.corner}>
          <View style={[styles.cornerPola, { top: -listTop, height: listTop + 36 }]}>
            <PolaHeader />
          </View>
        </View>
      ) : null}
      <View style={styles.backing} />
      <View style={[styles.panelHead, scrolled && styles.panelHeadLine]}>
        <View style={styles.panelTitleRow}>
          <Text style={font(700, 16)}>Transaksi</Text>
          <Text style={font(500, 13, colors.muted)} numberOfLines={1}>
            {sum.count ? countText(sum.count, 0) : ''}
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
      dark
      aside={
        <>
          <DayPicker day={day} today={today} onChange={onChangeDay} dark />
          <SyncBadge status={sync} compact quiet />
        </>
      }
    >
      <BottomEdge
        onWhite
        behind="transparent"
        footer={
          <View style={styles.bottomBar}>
            {toast ? (
              <Text style={[font(600, 13, colors.profit), styles.toast]} accessibilityLiveRegion="polite">
                {toast}
              </Text>
            ) : null}
            <View style={styles.buttons}>
              <CalculatorButton count={held} onPress={onCalc} />
              <PillButton title="Pelunasan" variant="soft" onPress={onSettle} style={styles.settle} />
              <PillButton title={cartCount ? `Lanjutkan (${cartCount} barang)` : 'Catat transaksi'} onPress={onStart} style={styles.record} />
            </View>
          </View>
        }
      >
        {(space) => (
          <View ref={listBox} style={styles.flex} onLayout={() => listBox.current?.measureInWindow((_x, y) => setListTop(y))}>
            <FlatList
              key={day}
              data={data}
              initialNumToRender={8}
              windowSize={9}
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
              renderItem={({ item }) => ('head' in item ? head : card(item))}
              ListFooterComponent={
                <View style={[styles.rest, { paddingBottom: space + RISE }]}>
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
          </View>
        )}
      </BottomEdge>
    </Screen>
  );
});

function Stat({ label, value, info }: { label: string; value: number; info?: string }) {
  return (
    <View style={styles.flex}>
      <View style={styles.statLabel}>
        <InfoLabel label={label} info={info} style={font(500, 12.5, colors.heroMuted)} color={colors.heroMuted} />
      </View>
      <Text style={font(700, 15, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 20, gap: 14 },
  heroTop: { alignItems: 'flex-start', gap: 2 },
  tight: { letterSpacing: -0.5, flexShrink: 1 },
  // Tinggi sama dengan atau tanpa ⓘ, supaya angkanya sejajar.
  statLabel: { minHeight: 20, justifyContent: 'center', alignItems: 'flex-start' },
  heroGrid: { flexDirection: 'row', gap: 12 },
  corner: { position: 'absolute', top: 0, left: 0, right: 0, height: 36, backgroundColor: colors.ink, overflow: 'hidden' },
  cornerPola: { position: 'absolute', left: 0, right: 0 },
  // Alas putih lurus di bawah sudut: tepi kotak bersudut menyisakan garis gelap 1 piksel di kiri dan kanan (build #125).
  backing: { position: 'absolute', top: 36, bottom: 0, left: 0, right: 0, backgroundColor: colors.card },
  panelHead: { backgroundColor: colors.card, borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingTop: 20, paddingHorizontal: 22, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: 'transparent' },
  panelHeadLine: { borderBottomColor: 'rgba(16,20,24,0.10)' },
  panelTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  list: { flexGrow: 1 },
  // Saling menindih 1 titik: pembulatan piksel tidak menyisakan garis di antara potongan.
  sheet: { backgroundColor: colors.card, marginTop: -1, paddingTop: 1 },
  rest: { flexGrow: 1, backgroundColor: colors.card },
  overlap: { marginTop: -1, paddingTop: 1 },
  center: { padding: 24, gap: 6 },
  centerText: { textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 10,
  },
  toast: { alignSelf: 'center', textAlign: 'center', backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6, overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: 10 },
  settle: { flex: 1, paddingHorizontal: 12 },
  record: { flex: 1.35, paddingHorizontal: 12 },
  backToday: { alignSelf: 'flex-start' },
});
