import { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Pressable } from '../components/Pressable';
import { SegmentedControl } from '../components/SegmentedControl';
import { WalletSelect } from '../components/WalletSelect';
import { openBons } from '../lib/bon';
import { monthRange, shiftMonth } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { monthReport } from '../lib/monthReport';
import { borrowed, percentsFor, personalQuota, unpaidIn, type ShareRule } from '../lib/profitShare';
import { monthOf } from '../lib/reports';
import { useDebtSales, useMonthSales } from '../lib/sales';
import { ownerMoney, useBorrowed, useJournalSince, useSettlements } from '../lib/walletStore';
import { validateOwner, type OwnerMode, type Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';

const OPTIONS: { value: OwnerMode; label: string }[] = [
  { value: 'capital', label: 'Tambah modal' },
  { value: 'drawing', label: 'Ambil pribadi' },
];

type Props = {
  bizId: string;
  uid: string;
  wallets: Wallet[];
  initialWallet?: string;
  rule: ShareRule;
  /** Bulan berjalan "yyyy-mm". */
  month: string;
  onClose: () => void;
  onDone: (msg: string) => void;
};

/**
 * Uang pemilik: Tambah modal | Ambil pribadi. Keduanya bukan pendapatan dan bukan beban, jadi untung tidak berubah.
 *
 * Pagar jatah (Nuril 31 Des, "jangan ambil pribadi semudah itu"): lewat jatah = tidak bisa disimpan, kecuali darurat
 * dengan alasan; kelebihannya memotong jatah bulan depan. Tidak dikunci mati, supaya uang yang terpaksa diambil
 * tetap tercatat dan laci tidak kurang tanpa sebab.
 */
export function OwnerMoneySheet({ visible, ...props }: Props & { visible: boolean }) {
  const [urgent, setUrgent] = useState(false);
  const close = () => {
    setUrgent(false);
    props.onClose();
  };
  const done = (msg: string) => {
    setUrgent(false);
    props.onDone(msg);
  };
  return (
    <SheetModal visible={visible} onClose={close} onBack={urgent ? () => setUrgent(false) : undefined}>
      <OwnerForm {...props} onClose={close} onDone={done} urgent={urgent} setUrgent={setUrgent} />
    </SheetModal>
  );
}

/** Jatah bulan ini dari catatan yang sama dengan kartu Pembagian laba. null = belum dimuat. */
function useQuota(bizId: string, month: string, rule: ShareRule) {
  const { from, to } = monthRange(month);
  const sales = useMonthSales(bizId, month);
  const journals = useJournalSince(bizId, from, to);
  const debts = useDebtSales(bizId);
  const settled = useSettlements(bizId);
  const early = useBorrowed(bizId, month, true);
  const quota = useMemo(() => {
    if (!sales.sales || !journals.journals || !debts.sales || !settled.journals || !early.journals) return null;
    const r = monthReport(month, sales.sales, journals.journals);
    return personalQuota(percentsFor(rule, month), {
      net: r.netProfit,
      unpaid: unpaidIn(month, openBons(debts.sales, settled.journals)),
      drawn: r.drawn - r.drawnNext + borrowed(month, early.journals),
    });
  }, [month, rule, sales.sales, journals.journals, debts.sales, settled.journals, early.journals]);
  return { quota, error: sales.error ?? journals.error ?? debts.error ?? settled.error ?? early.error };
}

/** Dipasang ulang tiap lembar dibuka, jadi isiannya selalu mulai kosong. */
function OwnerForm({ bizId, uid, wallets, initialWallet, rule, month, onClose, onDone, urgent, setUrgent }: Props & { urgent: boolean; setUrgent: (on: boolean) => void }) {
  const list = wallets.filter((w) => w.active);
  const [mode, setMode] = useState<OwnerMode>('capital');
  const [wid, setWid] = useState<string | undefined>(initialWallet ?? list.find((w) => w.kind === 'cash')?.id);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const saved = useRef(false);
  const { quota, error } = useQuota(bizId, month, rule);

  const a = Number(amt || 0);
  const w = list.find((x) => x.id === wid);
  const capital = mode === 'capital';
  const short = !capital && w && a > w.balance;
  const now = monthOf(month);
  const next = shiftMonth(month, 1);
  const over = !capital && quota ? Math.max(0, a - quota.left) : 0;

  const save = () => {
    const err = validateOwner(w, a);
    if (err || !w) return Alert.alert('Periksa lagi', err ?? 'Pilih dompet.');
    if (saved.current) return; // ketuk dua kali = uang keluar dua kali
    if (over && !(urgent && reason.trim())) return;
    saved.current = true;
    ownerMoney(bizId, uid, w, mode, a, over ? `Darurat: ${reason.trim()}` : note, over ? { next, nextAmt: over } : undefined).catch((e: Error) =>
      Alert.alert('Gagal menyimpan', e.message),
    );
    onDone(capital ? `Modal ${formatRupiah(a)} masuk ke ${w.name}` : `${formatRupiah(a)} diambil dari ${w.name}`);
  };

  if (urgent && over && quota && w) {
    return (
      <SheetPanel
        key="urgent"
        title="Ambil darurat"
        subtitle={`${w.name} · ${formatNumber(a)}`}
        onClose={onClose}
        onBack={() => setUrgent(false)}
        footer={<PillButton title={`Ambil ${formatNumber(a)}`} onPress={save} disabled={!reason.trim()} />}
      >
        <Card>
          <Line label={`Dari jatah ${now}`} value={quota.left} />
          <Divider />
          <Line label={`Memotong jatah ${monthOf(next)}`} value={over} color={colors.loss} />
        </Card>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Kenapa tidak bisa menunggu?"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Alasan darurat"
          maxLength={190}
          multiline
          style={[font(500, 15), styles.reason]}
        />
        <Text style={[type.caption, styles.note]}>Alasannya wajib diisi dan tersimpan di catatan Ambil pribadi.</Text>
      </SheetPanel>
    );
  }

  // Selalu ada isinya: baris yang muncul-hilang membuat seluruh lembar melompat naik-turun (video 42238).
  const preview = !w
    ? ' '
    : capital
      ? `${w.name} ${a ? `+${formatNumber(a)} ` : ''}· bukan pendapatan`
      : `${w.name} ${a ? `−${formatNumber(a)} ` : ''}· sisa jatah ${quota ? formatNumber(Math.max(0, quota.left - a)) : '…'}`;

  return (
    <SheetPanel
      key="form"
      title="Uang pemilik"
      onClose={onClose}
      footer={
        <>
          {over ? (
            <Pressable
              onPress={() => {
                const err = validateOwner(w, a);
                if (err) return Alert.alert('Periksa lagi', err);
                setUrgent(true);
              }}
              accessibilityRole="button"
              style={styles.urgent}
            >
              <Text style={font(700, 14, colors.loss)}>Ini darurat</Text>
            </Pressable>
          ) : null}
          <PillButton title="Simpan" onPress={save} disabled={!capital && (!quota || !!over)} />
        </>
      }
    >
      <SegmentedControl options={OPTIONS} value={mode} onChange={setMode} />
      {capital ? null : (
        <Card>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={font(600, 14.5)}>Sisa jatah {now}</Text>
              <Text style={error && !quota ? font(600, 12, colors.loss) : type.tiny}>
                {quota ? `Jatah ${formatNumber(quota.quota)} · diambil ${formatNumber(quota.drawn)}` : error ? `Gagal dimuat: ${error}` : 'Memuat…'}
              </Text>
            </View>
            <Text style={font(800, 18, quota?.left ? colors.profit : colors.ink)}>{quota ? formatNumber(quota.left) : '…'}</Text>
          </View>
        </Card>
      )}
      <Card>
        <WalletSelect label={capital ? 'Masuk ke' : 'Diambil dari'} wallets={list} value={wid} onChange={setWid} />
        {short ? <Text style={[font(600, 13, colors.loss), styles.warn]}>Saldo {w.name} hanya {formatRupiah(w.balance)}.</Text> : null}
        <Divider />
        <FormRow
          label="Jumlah"
          info={
            capital
              ? 'Tambah modal: uang pribadimu masuk ke usaha. Bukan pendapatan, jadi untung tidak bertambah.'
              : 'Ambil pribadi (prive): uang usaha dipakai untuk keperluanmu. Bukan beban, jadi untung tidak berkurang. Jatahnya mengikuti untung bulan ini dan persen di Pembagian laba. Jatah bulan lalu diambil lewat Laporan, Bulan, Bagi laba.'
          }
        >
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah" />
        </FormRow>
      </Card>
      {over ? (
        <View style={styles.over}>
          <Text style={font(600, 13, colors.loss)}>
            Lebih {formatNumber(over)} dari jatah. {quota?.left ? 'Kurangi jumlahnya, atau tunggu untung bertambah.' : 'Tunggu untung bertambah.'}
          </Text>
        </View>
      ) : (
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Catatan (opsional)"
          placeholderTextColor={colors.muted}
          maxLength={200}
          style={[font(500, 15), styles.noteInput]}
        />
      )}
      <Text style={[type.caption, styles.note]}>{preview}</Text>
    </SheetPanel>
  );
}

function Line({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <View style={styles.row}>
      <Text style={[font(500, 14.5), styles.flex]}>{label}</Text>
      <Text style={font(700, 15.5, color ?? colors.ink)}>{formatNumber(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  over: { minHeight: 52, justifyContent: 'center', borderRadius: 24, backgroundColor: '#FBE4E2', paddingHorizontal: 20, paddingVertical: 10 },
  noteInput: { height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 0 },
  reason: { minHeight: 96, borderRadius: 24, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 14, textAlignVertical: 'top' },
  note: { paddingHorizontal: 8 },
  urgent: { height: 44, alignItems: 'center', justifyContent: 'center' },
});
