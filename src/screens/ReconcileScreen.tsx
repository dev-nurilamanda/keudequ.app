import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { Card, Divider } from '../components/Card';
import { Screen } from '../components/Screen';
import { closeDay, dayKey, fromDayKey } from '../lib/day';
import { formatNumber } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { cashCountOn } from '../lib/recap';
import { groupStatus, type GroupStatus, type ReconState } from '../lib/reconcile';
import { formatDay, formatTime } from '../lib/reports';
import { useJournalSince } from '../lib/walletStore';
import { CASH_WALLET, type Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';
import { checkedWhen, ReconTag, StockCheckSheet, WalletCheckSheet } from './ReconcileSheets';
import { CountSheet } from './ReportSheets';

type Props = {
  bizId: string;
  uid: string;
  wallets: Wallet[] | null;
  products: Product[] | null;
  recon: ReconState;
  onBack: () => void;
};

type WalletGroup = 'bank' | 'ewallet' | 'server';
type Open = 'cash' | 'goods' | WalletGroup;
const GROUPS: { kind: WalletGroup; label: string; icon: ComponentProps<typeof Ionicons>['name']; unit: string }[] = [
  { kind: 'bank', label: 'Bank', icon: 'card-outline', unit: 'rekening' },
  { kind: 'ewallet', label: 'E-wallet', icon: 'wallet-outline', unit: 'dompet' },
  { kind: 'server', label: 'Server', icon: 'phone-portrait-outline', unit: 'aplikasi' },
];

/**
 * Lainnya → Rekonsiliasi (pemilik, Nuril 27 Des): satu-satunya tempat mencocokkan catatan dengan kenyataan.
 * Bank, e-wallet, server, dan persediaan hanya dibandingkan; kas tunai memakai Hitung laci.
 */
export function ReconcileScreen({ bizId, uid, wallets, products, recon, onBack }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  // Sampai jam 01.00 masih tutup kasir hari kemarin.
  const today = closeDay();
  const { journals, error } = useJournalSince(bizId, fromDayKey(today).getTime());
  const cash = wallets?.find((w) => w.id === CASH_WALLET);
  const counted = journals ? cashCountOn(journals, today) : null;
  const goods = (products ?? []).filter((p) => tracksStock(p) && (p.active !== false || !!p.stock));
  const inKind = (kind: WalletGroup) => (wallets ?? []).filter((w) => w.kind === kind && w.active);

  const groups = GROUPS.map((g) => ({ ...g, list: inKind(g.kind), status: groupStatus(inKind(g.kind).map((w) => w.id), recon.w, today) }));
  const stock = groupStatus(goods.map((p) => p.id), recon.p, today.slice(0, 7));
  const parts = [...groups.map((g) => g.status), stock].filter((s) => s.state !== 'none');
  const done = parts.filter((s) => s.state === 'ok').length + (counted && !counted.diff ? 1 : 0);
  const total = parts.length + 1;
  const ready = wallets !== null && products !== null && journals !== null;

  const openCash = () => {
    if (!cash || !journals) return;
    if (cash.opened) setOpen('cash');
    else Alert.alert('Saldo awal belum diisi', 'Isi saldo awal Laci tunai dulu di tab Dompet, baru laci bisa dihitung.');
  };
  const when = (s: GroupStatus, text: string) => (s.last ? `${text}, terakhir ${checkedWhen(s.last)}` : text);
  const group = groups.find((g) => g.kind === open);

  return (
    <Screen title="Rekonsiliasi" onBack={onBack}>
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]} showsVerticalScrollIndicator={false}>
            {error ? <Text style={[font(600, 13, colors.loss), styles.note]}>Data gagal dimuat: {error}</Text> : null}
            {today !== dayKey() ? <Text style={[type.caption, styles.note]}>Sampai jam 01.00 masih masuk {formatDay(today)}.</Text> : null}
            <View style={styles.hero}>
              <Text style={font(500, 13, colors.heroMuted)}>Sudah cocok</Text>
              <Text style={font(800, 21, '#FFFFFF')}>{ready ? `${done} dari ${total} bagian` : '…'}</Text>
              <View style={styles.bar}>
                <View style={{ flex: ready ? done : 0, backgroundColor: colors.mint }} />
                <View style={{ flex: ready ? total - done : 1 }} />
              </View>
            </View>
            <Card>
              <Row
                icon="cash-outline"
                title="Kas Tunai"
                sub={counted ? `Dihitung ${formatTime(counted.at)}` : 'Belum dihitung hari ini'}
                tag={!journals ? null : !counted ? <ReconTag tone="todo" text="Belum" /> : counted.diff ? <ReconTag tone="diff" text={`${counted.diff < 0 ? 'Kurang' : 'Lebih'} ${formatNumber(Math.abs(counted.diff))}`} /> : <ReconTag tone="ok" text="Pas" />}
                onPress={openCash}
              />
              {groups.map((g) => (
                <View key={g.kind}>
                  <Divider />
                  <Row
                    icon={g.icon}
                    title={g.label}
                    sub={!wallets ? '…' : g.list.length ? when(g.status, `${g.list.length} ${g.unit}`) : 'Belum ada di tab Dompet'}
                    tag={<StatusTag s={g.status} />}
                    onPress={g.list.length ? () => setOpen(g.kind) : undefined}
                  />
                </View>
              ))}
              <Divider />
              <Row
                icon="cube-outline"
                title="Persediaan"
                sub={!products ? '…' : goods.length ? `${stock.checked} dari ${goods.length} produk bulan ini` : 'Belum ada barang'}
                tag={<StatusTag s={stock} stock />}
                onPress={goods.length ? () => setOpen('goods') : undefined}
              />
            </Card>
            <Text style={[type.caption, styles.note]}>Selisih kas langsung masuk Laporan. Selisih yang lain hanya ditampilkan: cari sebabnya, catat, lalu cocokkan lagi.</Text>
          </ScrollView>
        )}
      </BottomEdge>

      {group ? <WalletCheckSheet title={group.label} bizId={bizId} wallets={group.list} checks={recon.w} onClose={() => setOpen(null)} /> : null}
      {open === 'goods' ? <StockCheckSheet bizId={bizId} products={goods} checks={recon.p} onClose={() => setOpen(null)} /> : null}
      <CountSheet
        visible={open === 'cash'}
        bizId={bizId}
        uid={uid}
        book={(cash?.balance ?? 0) - (counted?.diff ?? 0)}
        current={cash?.balance ?? 0}
        onClose={() => setOpen(null)}
      />
    </Screen>
  );
}

function StatusTag({ s, stock }: { s: GroupStatus; stock?: boolean }) {
  if (s.state === 'none') return null;
  if (s.state === 'ok') return <ReconTag tone="ok" text="Cocok" />;
  if (s.state === 'todo') return <ReconTag tone="todo" text={s.checked ? 'Sebagian' : 'Belum'} />;
  const [d] = s.diffs;
  return <ReconTag tone="diff" text={s.diffs.length > 1 || stock ? `${s.diffs.length} selisih` : `${d < 0 ? 'Kurang' : 'Lebih'} ${formatNumber(Math.abs(d))}`} />;
}

function Row({ icon, title, sub, tag, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; title: string; sub: string; tag: ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={19} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={font(600, 15)}>{title}</Text>
        <Text style={type.caption} numberOfLines={2}>{sub}</Text>
      </View>
      {tag}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 12 },
  hero: { backgroundColor: colors.ink, borderRadius: 24, padding: 16, gap: 4 },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#39414A', marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 64 },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  note: { paddingHorizontal: 16 },
});
