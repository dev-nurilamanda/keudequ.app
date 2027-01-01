import { Ionicons } from '@expo/vector-icons';
import { Fragment, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { groupDebtors, type Bon } from '../lib/bon';
import { formatNumber } from '../lib/format';
import { countText, type summarize } from '../lib/ledger';
import { isMoney, totalAssets, type Recap, type drawingsOn, type drawerFlow } from '../lib/recap';
import { formatDay, formatTime } from '../lib/reports';
import { CASH_WALLET, type WalletKind } from '../lib/wallets';
import { colors, font, type } from '../theme';

export type ReportDetail = 'profit' | 'assets' | 'drawn' | 'debt' | WalletKind;

type Props = {
  /** null = tertutup. */
  detail: ReportDetail | null;
  day: string;
  isToday: boolean;
  isOwner: boolean;
  recap: Recap;
  /** Ambil pribadi hari itu satu per satu (hanya dibuka pemilik). */
  drawings: ReturnType<typeof drawingsOn>;
  flow: ReturnType<typeof drawerFlow>;
  sales: ReturnType<typeof summarize>;
  /** Bon yang belum lunas pada akhir hari itu. */
  bons: Bon[];
  owed: number;
  /** Uang usaha yang dipinjamkan (Lainnya → Piutang). Namanya tidak ditampilkan: kasir juga membuka Laporan. */
  lent: number;
  onClose: () => void;
  onOpenDay: (day: string) => void;
  onOpenWallet: (id: string) => void;
  onSettle: () => void;
};

const TITLE: Record<ReportDetail, string> = {
  profit: 'Untung bersih',
  assets: 'Total harta',
  drawn: 'Ambil pribadi',
  debt: 'Bon belum lunas',
  cash: 'Laci tunai',
  bank: 'Bank',
  ewallet: 'E-wallet',
  server: 'Deposit server',
  goods: 'Barang',
};

const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : formatNumber(n));
const minus = (n: number) => (n ? `−${formatNumber(n)}` : '0');

/** Rincian tiap kotak Laporan. Satu lembar berganti isi. */
export function ReportDetailSheet({ detail, day, isToday, isOwner, recap: r, drawings, flow, sales, bons, owed, lent, onClose, onOpenDay, onOpenWallet, onSettle }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const leave = (go: () => void) => () => {
    onClose();
    go();
  };
  // Pelunasan juga sebuah Modal: tunggu lembar ini benar-benar tertutup, kalau tidak sering gagal muncul di Android.
  const settle = () => {
    onClose();
    clearTimeout(timer.current);
    timer.current = setTimeout(onSettle, 350);
  };

  const body = (d: ReportDetail) => {
    if (d === 'profit') {
      return (
        <Lines
          rows={[
            ['Penjualan produk', formatNumber(r.productRevenue)],
            ['Pendapatan jasa', formatNumber(r.serviceRevenue), 'Admin dan cashback transfer, admin tarik tunai'],
            ['Total pendapatan', formatNumber(r.revenue), countText(sales.count, 0), true],
            ['HPP (modal terjual)', minus(r.cost)],
            ['Pengeluaran', minus(r.expense), r.bankFee ? `Termasuk biaya bank transfer ${formatNumber(r.bankFee)}` : undefined],
            ['Selisih laci', signed(r.drawerDiff), r.counted ? undefined : 'Laci belum dihitung'],
            ...(r.income ? [['Pendapatan lain', signed(r.income), 'Bunga dan cashback'] as LineRow] : []),
            ['Untung bersih', formatNumber(r.netProfit), r.late.length ? `Termasuk batal penjualan hari lain ${signed(r.lateNet)}` : undefined, true, r.netProfit < 0 ? colors.loss : colors.profit],
          ]}
        />
      );
    }
    if (d === 'assets') {
      const sum = (f: (k: WalletKind) => boolean) => r.wallets.reduce((a, w) => (f(w.kind) ? a + w.balance : a), 0);
      return (
        <>
          <Lines
            rows={[
              ['Uang', formatNumber(r.totalMoney), 'Laci, bank, dan e-wallet'],
              ['Deposit server', formatNumber(sum((k) => k === 'server')), 'Hanya untuk jualan pulsa'],
              ['Barang', formatNumber(sum((k) => !isMoney(k) && k !== 'server')), 'Harga modal, jadi uang setelah laku'],
              ['Bon', formatNumber(owed), 'Uangmu yang masih di pelanggan'],
              ...(lent ? [['Pinjaman', formatNumber(lent), 'Uang kios yang dipinjam orang'] as LineRow] : []),
              ['Total harta', formatNumber(totalAssets(r.wallets, owed + lent)), undefined, true],
            ]}
          />
          {isOwner ? (
            <>
              <Text style={[type.section, styles.section]}>Uang pemilik {isToday ? 'hari ini' : 'hari itu'}</Text>
              <Lines rows={[['Tambah modal', signed(r.capital)], ['Ambil pribadi', minus(r.drawn)]]} />
              <Text style={[type.caption, styles.section]}>Mengubah harta, tidak mengubah untung.</Text>
            </>
          ) : null}
        </>
      );
    }
    if (d === 'drawn') {
      return (
        <>
          <Lines rows={[...drawings.map((x): LineRow => [formatTime(x.at), formatNumber(x.amount), x.note]), ['Total', formatNumber(r.drawn), undefined, true]]} />
          <Text style={[type.caption, styles.section]}>Mengurangi harta, tidak mengurangi untung.</Text>
        </>
      );
    }
    if (d === 'cash') {
      return (
        <Lines
          rows={[
            ['Saldo awal hari', formatNumber(flow.start)],
            ['Uang masuk', signed(flow.in)],
            ['Uang keluar', minus(flow.out)],
            ...(r.counted ? [['Selisih hitungan', signed(r.drawerDiff), undefined, false, r.drawerDiff < 0 ? colors.loss : undefined] as LineRow] : []),
            [isToday ? 'Saldo sekarang' : 'Saldo akhir hari', formatNumber(r.drawerBalance), undefined, true],
            [
              'Hitungan fisik',
              r.counted ? formatNumber(r.drawerCount) : 'Tidak dihitung',
              r.countedAt === null ? undefined : `Pukul ${formatTime(r.countedAt)}${r.drawerAfter ? ` · sesudahnya ${signed(r.drawerAfter)}` : ''}`,
            ],
          ]}
        />
      );
    }
    if (d === 'debt') {
      const people = groupDebtors(bons);
      // Bon yang kemudian dibatalkan tidak lagi punya nama di daftar, tapi hari itu masih piutang.
      const gone = owed - people.reduce((a, p) => a + p.total, 0);
      const rows: LineRow[] = people.map((p) => [p.name, formatNumber(p.total), p.bons.map((b) => b.sale.note).filter(Boolean).join(' · ') || `${p.bons.length} bon`]);
      if (gone) rows.push(['Bon yang kemudian dibatalkan', formatNumber(gone)]);
      if (lent) rows.push(['Pinjaman', formatNumber(lent), 'Rinciannya di Lainnya, Piutang']);
      return rows.length ? <Lines rows={[...rows, ['Total', formatNumber(owed + lent), undefined, true]]} /> : <Text style={[type.caption, styles.empty]}>Tidak ada yang berutang.</Text>;
    }
    const list = r.wallets.filter((w) => w.kind === d);
    if (!list.length) return <Text style={[type.caption, styles.empty]}>Belum ada dompet jenis ini.</Text>;
    return (
      <>
        <Card>
          {list.map((w, i) => (
            <Fragment key={w.id}>
              {i ? <Divider /> : null}
              <Pressable
                onPress={leave(() => onOpenWallet(w.id))}
                accessibilityRole="button"
                accessibilityHint="Lihat mutasi"
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
              >
                <Text style={[font(500, 14.5), styles.flex]} numberOfLines={1}>{w.name}</Text>
                <Text style={font(700, 14.5)}>{formatNumber(w.balance)}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.muted} />
              </Pressable>
            </Fragment>
          ))}
          {list.length > 1 ? (
            <>
              <Divider />
              <Line row={['Total', formatNumber(list.reduce((a, w) => a + w.balance, 0)), undefined, true]} />
            </>
          ) : null}
        </Card>
        <Text style={[type.caption, styles.section]}>Ketuk satu dompet untuk melihat mutasinya.</Text>
      </>
    );
  };

  const footer = (d: ReportDetail) =>
    d === 'profit' ? (
      <PillButton title="Lihat transaksi" variant="secondary" onPress={leave(() => onOpenDay(day))} />
    ) : d === 'cash' ? (
      <PillButton title="Lihat mutasi" variant="secondary" onPress={leave(() => onOpenWallet(CASH_WALLET))} />
    ) : d === 'debt' && isToday && bons.length ? (
      <PillButton title="Buka Pelunasan" onPress={settle} />
    ) : undefined;

  return (
    <SheetModal visible={detail !== null} onClose={onClose}>
      {detail ? (
        <SheetPanel title={detail === 'debt' && lent ? 'Piutang' : TITLE[detail]} subtitle={isToday ? `Hari ini, ${formatDay(day)}` : `Akhir hari ${formatDay(day)}`} onClose={onClose} footer={footer(detail)}>
          {body(detail)}
        </SheetPanel>
      ) : null}
    </SheetModal>
  );
}

/** Label, nilai, keterangan kecil, tebal, warna nilai. */
type LineRow = [label: string, value: string, sub?: string, bold?: boolean, color?: string];

function Lines({ rows }: { rows: LineRow[] }) {
  return (
    <Card>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i ? <Divider /> : null}
          <Line row={row} />
        </Fragment>
      ))}
    </Card>
  );
}

function Line({ row: [label, value, sub, bold, color] }: { row: LineRow }) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={font(bold ? 700 : 500, 14.5)} numberOfLines={1}>{label}</Text>
        {sub ? <Text style={type.tiny} numberOfLines={2}>{sub}</Text> : null}
      </View>
      <Text style={font(bold ? 800 : 600, bold ? 15.5 : 14.5, color ?? colors.ink)}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11, minHeight: 48 },
  section: { paddingHorizontal: 16 },
  empty: { textAlign: 'center', paddingVertical: 20 },
});
