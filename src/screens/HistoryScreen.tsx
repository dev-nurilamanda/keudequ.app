import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { BonTrail } from '../components/BonTrail';
import { ChipRow } from '../components/Chip';
import { DayNav } from '../components/DayNav';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { dayKey, dayRange } from '../lib/day';
import { formatNumber } from '../lib/format';
import { HISTORY_GROUPS, historyEvents, type HistoryEvent, type HistoryIcon } from '../lib/history';
import type { Sale } from '../lib/ledger';
import { formatWhen, listTime } from '../lib/reports';
import { useDaySales, useDebtSales, useSale } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { useJournalSince, useSettlements } from '../lib/walletStore';
import type { Journal, Wallet } from '../lib/wallets';
import { colors, font, radius, type } from '../theme';
import { SaleDetailPanel, type Replace } from './SaleDetailSheet';

type Props = {
  bizId: string;
  uid: string;
  ownerUid: string;
  isOwner: boolean;
  todaySales: Sale[] | null;
  wallets: Wallet[] | null;
  sync: SyncStatus;
  productExists: (id: string) => boolean;
  onReplace: (r: Replace) => void;
  onBack: () => void;
};

const ICON: Record<HistoryIcon, IconName> = {
  sale: 'cart-outline',
  debt: 'receipt-outline',
  transfer: 'arrow-up',
  withdraw: 'arrow-down',
  void: 'arrow-undo-outline',
  expense: 'bag-handle-outline',
  settle: 'rupiah',
  count: 'checkmark',
  move: 'swap-horizontal',
  owner: 'person-outline',
  income: 'trending-up-outline',
};
const TONE = { in: colors.profit, out: colors.loss, debt: colors.debt, flat: colors.ink } as const;

/** Riwayat: semua kejadian uang satu hari, ketuk → debit & kredit (docs/design/riwayat/draf.png). Hanya untuk dilihat. */
export function HistoryScreen({ bizId, uid, ownerUid, isOwner, todaySales, wallets, sync, productExists, onReplace, onBack }: Props) {
  const today = dayKey();
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && picked < today ? picked : today;
  const isToday = day === today;
  const [group, setGroup] = useState<string | null>(null);
  const { from, to } = dayRange(day);
  const { journals, error: journalError } = useJournalSince(bizId, from, isToday ? undefined : to); // hari ini: pembacaan yang sama dengan Laporan
  const other = useDaySales(bizId, isToday ? null : day);
  const sales = isToday ? todaySales : other.sales;
  const error = journalError ?? (isToday ? null : other.error);

  const debts = useDebtSales(bizId);
  const settlements = useSettlements(bizId);
  const bons = debts.sales && settlements.journals ? { sales: debts.sales, journals: settlements.journals } : null;
  const bonsReady = bons !== null || !!(debts.error ?? settlements.error);

  const events = journals && sales && wallets && bonsReady ? historyEvents({ day, journals, sales, bons, wallets, isOwner, ownerUid }) : null;
  const list = events?.filter((e) => !group || e.groups.includes(group)) ?? [];

  // Satu lembar berganti isi (jurnal → transaksi): dua Modal berurutan di Android sering gagal muncul.
  const [openId, setOpenId] = useState<string | null>(null);
  const [saleId, setSaleId] = useState<string | null>(null);
  const open = events?.find((e) => e.id === openId) ?? null;
  const detail = useSale(bizId, saleId);
  const close = () => {
    setOpenId(null);
    setSaleId(null);
  };

  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = setTimeout(() => setToast(''), 4000);
  };

  return (
    <Screen title="Riwayat" aside={<SyncBadge status={sync} compact quiet />} onBack={onBack}>
      <View style={styles.pad}>
        <DayNav day={day} today={today} sub={events ? `${events.length} kejadian` : '…'} onChange={(d) => setPicked(d >= today ? null : d)} />
      </View>
      <View style={styles.chips}>
        <ChipRow items={HISTORY_GROUPS} value={group} onChange={setGroup} />
      </View>
      {toast ? <Text style={[font(600, 13, colors.profit), styles.center]}>{toast}</Text> : null}
      {error ? (
        <Text style={[font(600, 14, colors.loss), styles.center]}>Riwayat gagal dimuat: {error}</Text>
      ) : !events ? (
        <LateSpinner key={day} />
      ) : (
        <BottomEdge>
          {(space) => (
            <FlatList
              key={`${day}/${group ?? ''}`}
              data={list}
              keyExtractor={(e) => e.id}
              contentContainerStyle={[styles.list, { paddingBottom: space + RISE }]}
              renderItem={({ item, index }) => (
                <View style={[styles.clip, index === 0 ? styles.top : styles.joined, index === list.length - 1 && styles.bottom]}>
                  {index ? <Divider /> : null}
                  <EventRow event={item} onPress={() => setOpenId(item.id)} />
                </View>
              )}
              ListEmptyComponent={
                <Text style={[type.caption, styles.center]}>
                  {group && events.length ? `Tidak ada kejadian ${group.toLowerCase()} ${isToday ? 'hari ini' : 'pada hari itu'}.` : `Belum ada kejadian uang ${isToday ? 'hari ini' : 'pada hari itu'}.`}
                </Text>
              }
            />
          )}
        </BottomEdge>
      )}

      <SheetModal visible={open !== null} onClose={close}>
        {!open ? null : saleId ? (
          detail.sale ? (
            <SaleDetailPanel
              bizId={bizId}
              uid={uid}
              sale={detail.sale}
              productExists={productExists}
              onClose={close}
              onReplace={onReplace}
              onDone={(msg) => {
                close();
                say(msg);
              }}
            />
          ) : (
            <SheetPanel title={open.title} onClose={close}>
              {detail.error ? (
                <Text style={[font(600, 14, colors.loss), styles.center]}>{detail.error}</Text>
              ) : (
                <ActivityIndicator style={styles.loading} color={colors.ink} />
              )}
            </SheetPanel>
          )
        ) : (
          <JournalPanel event={open} bon={bons?.sales.find((s) => s.id === open.saleId)} settlements={bons?.journals ?? []} onClose={close} onOpenSale={setSaleId} />
        )}
      </SheetModal>
    </Screen>
  );
}

/** Data di HP biasanya siap seketika: tanda memuat baru muncul bila memang lama, supaya ganti hari tidak berkedip. */
function LateSpinner() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 300);
    return () => clearTimeout(t);
  }, []);
  return late ? <ActivityIndicator style={styles.loading} color={colors.ink} /> : null;
}

const amountText = (e: HistoryEvent) => (e.tone === 'in' ? '+' : '') + formatNumber(e.amount);

function EventRow({ event: e, onPress }: { event: HistoryEvent; onPress: () => void }) {
  const sub = [listTime(e.at, e.done), e.sub, e.pending ? 'belum terkirim' : ''].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${e.title}, ${amountText(e)}, ${sub}`}
      accessibilityHint="Lihat debit dan kredit"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
    >
      <View style={styles.icon}>
        <Icon name={ICON[e.icon]} size={18} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={font(600, 14.5)} numberOfLines={1}>{e.title}</Text>
        <Text style={type.tiny} numberOfLines={2}>{sub}</Text>
      </View>
      <Text style={font(700, 14.5, TONE[e.tone])}>{amountText(e)}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function JournalPanel({
  event: e,
  bon,
  settlements,
  onClose,
  onOpenSale,
}: {
  event: HistoryEvent;
  /** Bon yang menyangkut kejadian ini, bila ada. */
  bon?: Sale;
  settlements: Journal[];
  onClose: () => void;
  onOpenSale: (id: string) => void;
}) {
  const { saleId } = e;
  const debit = e.lines.reduce((a, l) => a + Math.max(l.amt, 0), 0);
  const credit = e.lines.reduce((a, l) => a + Math.max(-l.amt, 0), 0);
  return (
    <SheetPanel
      title={e.title}
      subtitle={`${formatWhen(e.done ?? e.at)}${e.pending ? ' · belum terkirim' : ''}`}
      onClose={onClose}
      footer={saleId ? <PillButton title="Lihat transaksi" variant="secondary" onPress={() => onOpenSale(saleId)} /> : undefined}
    >
      {e.facts.length ? (
        <Card>
          {e.facts.map(([k, v], i) => (
            <View key={k}>
              {i ? <Divider /> : null}
              <View style={styles.fact}>
                <Text style={font(500, 14, colors.muted)}>{k}</Text>
                <Text style={[font(700, 14), styles.value]}>{v}</Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      {bon ? <BonTrail sale={bon} journals={settlements} /> : null}
      <Text style={[type.section, styles.section]}>Jurnal</Text>
      {e.lines.length ? (
        <>
          <Card>
            <Cells account="Akun" debit="Debit" credit="Kredit" head />
            {e.lines.map((l, i) => (
              <View key={i}>
                <Divider />
                <Cells account={l.account} debit={l.amt > 0 ? formatNumber(l.amt) : ''} credit={l.amt < 0 ? formatNumber(-l.amt) : ''} />
              </View>
            ))}
            <Divider />
            <Cells account="Total" debit={formatNumber(debit)} credit={formatNumber(credit)} bold />
          </Card>
          <Text style={[font(600, 13, debit === credit ? colors.profit : colors.loss), styles.center]}>
            {debit === credit ? '✓ Debit dan kredit sama' : 'Debit dan kredit tidak sama'}
          </Text>
        </>
      ) : (
        <Text style={[type.caption, styles.note]}>{e.empty ?? 'Tidak ada jurnal.'}</Text>
      )}
    </SheetPanel>
  );
}

function Cells({ account, debit, credit, head, bold }: { account: string; debit: string; credit: string; head?: boolean; bold?: boolean }) {
  const f = head ? font(600, 12.5, colors.muted) : font(bold ? 700 : 500, 14);
  const n = head ? f : font(bold ? 700 : 600, 14);
  return (
    <View style={styles.cells}>
      <Text style={[f, styles.flex]}>{account}</Text>
      <Text style={[n, styles.num]} numberOfLines={1} adjustsFontSizeToFit>{debit}</Text>
      <Text style={[n, styles.num]} numberOfLines={1} adjustsFontSizeToFit>{credit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16 },
  chips: { paddingVertical: 10 },
  list: { paddingHorizontal: 16 },
  clip: { overflow: 'hidden', backgroundColor: colors.card },
  top: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  // Baris saling menindih 1 titik: pembulatan piksel tidak lagi menyisakan celah tipis (foto 42577).
  joined: { marginTop: -1 },
  bottom: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  center: { textAlign: 'center', paddingHorizontal: 16, paddingVertical: 4 },
  loading: { padding: 24 },
  section: { paddingHorizontal: 16, paddingTop: 4 },
  note: { paddingHorizontal: 16 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  value: { flexShrink: 1, textAlign: 'right' },
  cells: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  num: { width: 88, textAlign: 'right' },
});
