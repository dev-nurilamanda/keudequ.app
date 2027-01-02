import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Pressable } from '../components/Pressable';
import { Screen } from '../components/Screen';
import { WalletSelect } from '../components/WalletSelect';
import { calendarKey, fromDayKey } from '../lib/day';
import { formatNumber, formatRupiah } from '../lib/format';
import { lateLoans, loanWallets, MAX_WHO, MAX_WHY, openLoans, paidLoans, readLoans, validateLoan, validateRepay, type Loan } from '../lib/loans';
import { cancelLoan, lend, repay } from '../lib/loanStore';
import { dueState } from '../lib/notes';
import { formatDay, formatTime, formatWhen } from '../lib/reports';
import { CASH_WALLET, walletOf, type Journal, type Wallet } from '../lib/wallets';
import { colors, font, type, heroGlow } from '../theme';

const fail = (e: Error) => Alert.alert('Gagal menyimpan', e.message);
const withYear = (day: string) => `${formatDay(day)} ${day.slice(0, 4)}`;
const dayMs = 86_400_000;

type Props = {
  bizId: string;
  uid: string;
  wallets: Wallet[] | null;
  /** Semua jurnal piutang lain; null = belum dimuat. */
  journals: Journal[] | null;
  error: string | null;
  onBack: () => void;
};

/** Lainnya → Piutang (pemilik, Nuril 30 Des, docs/design/piutang/draf-pinjaman.png). Bon pelanggan tetap di Pelunasan. */
export function LoansScreen({ bizId, uid, wallets, journals, error, onBack }: Props) {
  const [sheet, setSheet] = useState<{ id: string; paying: boolean } | 'add' | null>(null);
  const [showPaid, setShowPaid] = useState(false);
  const today = calendarKey(new Date());
  const all = readLoans(journals ?? []);
  const open = openLoans(all);
  const paid = paidLoans(all);
  const late = lateLoans(open, today);
  const loan = sheet && sheet !== 'add' ? (all.find((l) => l.id === sheet.id) ?? null) : null;
  const paying = !!loan && loan.left > 0 && sheet !== 'add' && !!sheet?.paying;
  const names = (id: string) => wallets?.find((w) => w.id === id)?.name ?? 'dompet terhapus';
  const usable = loanWallets(wallets ?? []);
  const close = () => setSheet(null);

  return (
    <Screen title="Piutang" onBack={onBack}>
      <BottomEdge
        footer={
          <View style={styles.footer}>
            <PillButton title="Catat piutang" onPress={() => setSheet('add')} disabled={!wallets} />
          </View>
        }
      >
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]} showsVerticalScrollIndicator={false}>
            {error ? <Text style={[font(600, 13, colors.loss), styles.side]}>Data gagal dimuat: {error}</Text> : null}
            {!journals ? (
              error ? null : <ActivityIndicator style={styles.wait} color={colors.ink} />
            ) : (
              <>
                <View style={styles.hero}>
                  <Text style={font(500, 13, colors.heroMuted)}>Belum kembali</Text>
                  <Text style={[font(800, 27, '#FFFFFF'), styles.big]} numberOfLines={1} adjustsFontSizeToFit>{formatRupiah(open.reduce((s, l) => s + l.left, 0))}</Text>
                  <Text style={font(500, 12.5, colors.heroMuted)}>
                    {open.length ? `${open.length} catatan${late ? ` · ${late} lewat janji` : ''}` : 'Tidak ada uang kios di orang lain'}
                  </Text>
                </View>
                {open.length ? (
                  <Card>
                    {open.map((l, i) => (
                      <View key={l.id}>
                        {i ? <Divider /> : null}
                        <LoanRow loan={l} value={l.left} today={today} onPress={() => setSheet({ id: l.id, paying: false })} />
                      </View>
                    ))}
                  </Card>
                ) : null}
                {paid.length ? (
                  <Card>
                    <Pressable
                      onPress={() => setShowPaid((s) => !s)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: showPaid }}
                      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}
                    >
                      <Text style={[font(600, 14.5), styles.flex]}>Sudah lunas</Text>
                      <Text style={font(700, 14.5)}>{paid.length}</Text>
                      <Ionicons name={showPaid ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                    </Pressable>
                    {showPaid
                      ? paid.map((l) => (
                          <View key={l.id}>
                            <Divider />
                            <LoanRow loan={l} value={l.amount} today={today} onPress={() => setSheet({ id: l.id, paying: false })} />
                          </View>
                        ))
                      : null}
                  </Card>
                ) : null}
              </>
            )}
          </ScrollView>
        )}
      </BottomEdge>

      <SheetModal visible={sheet === 'add' || !!loan} onClose={close} onBack={paying ? () => setSheet({ id: loan.id, paying: false }) : undefined}>
        {sheet === 'add' ? (
          <AddPanel wallets={usable} today={today} onClose={close} onSave={(w, l) => {
            lend(bizId, uid, w, l).catch(fail);
            close();
          }} />
        ) : loan && paying ? (
          <PayPanel loan={loan} wallets={usable} onBack={() => setSheet({ id: loan.id, paying: false })} onClose={close} onSave={(w, amount) => {
            repay(bizId, uid, w, loan, amount).catch(fail);
            setSheet({ id: loan.id, paying: false });
          }} />
        ) : loan ? (
          <DetailPanel loan={loan} today={today} name={names} onClose={close} onPay={() => setSheet({ id: loan.id, paying: true })} onCancel={() => {
            cancelLoan(bizId, uid, loan).catch(fail);
            close();
          }} />
        ) : null}
      </SheetModal>
    </Screen>
  );
}

function LoanRow({ loan, value, today, onPress }: { loan: Loan; value: number; today: string; onPress: () => void }) {
  const state = loan.left > 0 ? dueState(loan.due, today) : null;
  const days = Math.round((fromDayKey(today).getTime() - fromDayKey(loan.due || today).getTime()) / dayMs);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="Lihat rincian" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <View style={styles.flex}>
        <Text style={font(600, 14.5)} numberOfLines={1}>{loan.who}</Text>
        <Text style={type.tiny} numberOfLines={1}>{loan.why.replace(/\s+/g, ' ')}</Text>
        <Text style={state === 'late' || state === 'today' ? font(600, 12, colors.loss) : type.tiny} numberOfLines={1}>
          {!state ? `Lunas ${formatDay(calendarKey(new Date(loan.steps[0].at)))}` : state === 'late' ? `Lewat janji ${days} hari` : state === 'today' ? 'Janji hari ini' : `Janji ${formatDay(loan.due)}`}
        </Text>
      </View>
      <Text style={font(700, 14.5)}>{formatNumber(value)}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function AddPanel({ wallets, today, onClose, onSave }: { wallets: Wallet[]; today: string; onClose: () => void; onSave: (w: Wallet, l: { who: string; amount: number; due: string; why: string }) => void }) {
  const [who, setWho] = useState('');
  const [amt, setAmt] = useState('');
  const [from, setFrom] = useState(CASH_WALLET);
  const [due, setDue] = useState('');
  const [why, setWhy] = useState('');
  const saved = useRef(false); // ketukan ganda tidak mencatat dua kali
  const amount = Number(amt || 0);
  const wallet = wallets.find((w) => w.id === from);
  const data = { who, amount, due, why };
  const err = validateLoan(data, wallet);
  const short = !!wallet && amount > wallet.balance;
  const save = () => {
    if (err || !wallet || saved.current) return;
    saved.current = true;
    onSave(wallet, data);
  };
  return (
    <SheetPanel title="Catat piutang" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} disabled={!!err} />}>
      <Card>
        <View style={styles.line}>
          <Text style={font(600, 15)}>Siapa</Text>
          <TextInput value={who} onChangeText={setWho} placeholder="mis. Ayah" placeholderTextColor={colors.muted} maxLength={MAX_WHO} accessibilityLabel="Siapa" style={[font(700, 15), styles.who]} />
        </View>
        <Divider />
        <FormRow label="Jumlah">
          <MoneyInput value={amt} onChangeText={setAmt} error={short} accessibilityLabel="Jumlah" />
        </FormRow>
        <Divider />
        <WalletSelect label="Uang dari" wallets={wallets} value={from} onChange={setFrom} />
        <Divider />
        <Pressable
          onPress={() =>
            DateTimePickerAndroid.open({
              value: fromDayKey(due || today),
              mode: 'date',
              minimumDate: fromDayKey(today),
              onChange: (e, d) => {
                if (e.type === 'set' && d) setDue(calendarKey(d));
              },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Janji kembali ${due ? withYear(due) : 'belum dipilih'}, ketuk untuk memilih tanggal`}
          style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.pressed }]}
        >
          <Text style={font(600, 15)}>Janji kembali</Text>
          <Text style={[font(due ? 700 : 500, 15, due ? colors.ink : colors.muted), styles.right]} numberOfLines={1}>{due ? withYear(due) : 'Pilih tanggal'}</Text>
          <Ionicons name="chevron-expand" size={20} color={colors.muted} />
        </Pressable>
        <Divider />
        <View style={styles.why}>
          <Text style={font(600, 15)}>Untuk apa</Text>
          <TextInput
            value={why}
            onChangeText={setWhy}
            placeholder="Tulis rinciannya, mis. beli obat, dikembalikan setelah panen"
            placeholderTextColor={colors.muted}
            maxLength={MAX_WHY}
            multiline
            accessibilityLabel="Untuk apa"
            style={[font(600, 14.5), styles.area]}
          />
        </View>
      </Card>
      <Text style={[short ? font(600, 12.5, colors.loss) : type.caption, styles.side]}>
        {short ? err : err || !wallet ? 'Semua wajib diisi.' : `${wallet.name} ${formatNumber(wallet.balance)} → ${formatNumber(wallet.balance - amount)}\nUntung tidak berubah.`}
      </Text>
    </SheetPanel>
  );
}

function DetailPanel({ loan, today, name, onClose, onPay, onCancel }: { loan: Loan; today: string; name: (walletId: string) => string; onClose: () => void; onPay: () => void; onCancel: () => void }) {
  const done = loan.left <= 0;
  const late = !done && dueState(loan.due, today) === 'late';
  const promise = late ? `lewat janji ${formatDay(loan.due)}` : `janji ${formatDay(loan.due)}`;
  const ask = () => {
    const moves = loan.undo
      .flatMap((l) => {
        const id = walletOf(l.acc);
        return id ? [`${name(id)} ${l.amt > 0 ? '+' : '−'}${formatNumber(Math.abs(l.amt))}`] : [];
      })
      .join('\n');
    Alert.alert('Batalkan catatan ini?', `Dipakai kalau salah catat, bukan kalau sudah dibayar.${loan.paid ? ' Cicilannya ikut dibatalkan.' : ''}\n\n${moves}\n\nJejaknya tetap ada di Riwayat.`, [
      { text: 'Tidak', style: 'cancel' },
      { text: 'Batalkan catatan', style: 'destructive', onPress: onCancel },
    ]);
  };
  return (
    <SheetPanel
      title={loan.who}
      subtitle={`Dicatat ${withYear(calendarKey(new Date(loan.at)))} · ${formatTime(loan.at)}`}
      onClose={onClose}
      footer={
        done ? undefined : (
          <>
            <PillButton title="Batalkan catatan" variant="danger" onPress={ask} />
            <PillButton title="Bayar / cicil" onPress={onPay} />
          </>
        )
      }
    >
      <View style={styles.hero}>
        <Text style={font(500, 13, colors.heroMuted)}>{done ? 'Lunas' : 'Sisa'}</Text>
        <Text style={[font(800, 27, '#FFFFFF'), styles.big]} numberOfLines={1} adjustsFontSizeToFit>{formatRupiah(done ? loan.amount : loan.left)}</Text>
        {loan.paid ? (
          <View style={styles.bar}>
            <View style={[styles.fill, { width: `${Math.min(100, (loan.paid / loan.amount) * 100)}%` }]} />
          </View>
        ) : null}
        <Text style={font(500, 12.5, late ? '#FF8A80' : colors.heroMuted)}>
          {done
            ? `Kembali semua ${withYear(calendarKey(new Date(loan.steps[0].at)))}`
            : loan.paid
              ? `Kembali ${formatNumber(loan.paid)} dari ${formatNumber(loan.amount)} · ${promise}`
              : promise.charAt(0).toUpperCase() + promise.slice(1)}
        </Text>
      </View>
      <Card style={styles.full}>
        <Text style={font(500, 13, colors.muted)}>Untuk apa</Text>
        <Text style={[font(600, 15), styles.text]}>{loan.why}</Text>
      </Card>
      <Card>
        {loan.steps.map((s, i) => (
          <View key={s.id}>
            {i ? <Divider /> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={font(600, 14.5)}>{s.act === 'lend' ? 'Dipinjamkan' : 'Dibayar'}</Text>
                <Text style={type.tiny} numberOfLines={2}>{formatWhen(s.at)} · {s.act === 'lend' ? 'dari' : 'ke'} {name(s.walletId)}</Text>
              </View>
              <Text style={font(700, 14.5, s.act === 'lend' ? colors.ink : colors.profit)}>{s.act === 'lend' ? '' : '+'}{formatNumber(s.amount)}</Text>
            </View>
          </View>
        ))}
      </Card>
    </SheetPanel>
  );
}

function PayPanel({ loan, wallets, onBack, onClose, onSave }: { loan: Loan; wallets: Wallet[]; onBack: () => void; onClose: () => void; onSave: (w: Wallet, amount: number) => void }) {
  const [amt, setAmt] = useState('');
  const [to, setTo] = useState(CASH_WALLET);
  const saved = useRef(false);
  const amount = Number(amt || 0);
  const wallet = wallets.find((w) => w.id === to);
  const err = validateRepay(loan.left, amount, wallet);
  const over = amount > loan.left;
  const save = () => {
    if (err || !wallet || saved.current) return;
    saved.current = true;
    onSave(wallet, amount);
  };
  return (
    <SheetPanel title="Bayar / cicil" subtitle={`${loan.who} · sisa ${formatNumber(loan.left)}`} onBack={onBack} onClose={onClose} footer={<PillButton title="Simpan pembayaran" onPress={save} disabled={!!err} />}>
      <Card>
        <FormRow label="Jumlah" info="Uang yang kembali bukan pendapatan, jadi untung tidak bertambah.">
          <MoneyInput value={amt} onChangeText={setAmt} error={over} accessibilityLabel="Jumlah dibayar" />
        </FormRow>
        <View style={styles.quick}>
          <Chip label={`Bayar semua ${formatNumber(loan.left)}`} selected={amount === loan.left} onCard onPress={() => setAmt(String(loan.left))} />
        </View>
        <Divider />
        <WalletSelect label="Masuk ke" wallets={wallets} value={to} onChange={setTo} />
      </Card>
      <Text style={[over ? font(600, 12.5, colors.loss) : type.caption, styles.side]}>
        {over ? err : !amount ? 'Boleh sebagian, sisanya tetap tercatat.' : amount === loan.left ? 'Lunas. Pengingatnya ikut selesai.' : `Sisa piutang jadi ${formatNumber(loan.left - amount)}.`}
      </Text>
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, gap: 12 },
  footer: { paddingHorizontal: 16, paddingBottom: 8 },
  side: { marginHorizontal: 16 },
  wait: { paddingVertical: 40 },
  flex: { flex: 1, gap: 1 },
  hero: { ...heroGlow, backgroundColor: colors.ink, borderRadius: 24, padding: 16, gap: 3 },
  big: { letterSpacing: -0.5 },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#3A424B', overflow: 'hidden', marginVertical: 6 },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.mint },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingHorizontal: 16 },
  who: { flex: 1, textAlign: 'right', paddingVertical: 0, height: 48 },
  right: { flex: 1, textAlign: 'right' },
  why: { padding: 16, gap: 10 },
  area: { minHeight: 88, borderRadius: 20, backgroundColor: colors.field, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' },
  full: { padding: 16, gap: 6 },
  text: { lineHeight: 22 },
  quick: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 14 },
});
