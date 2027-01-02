import { Fragment, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { SHARE_PARTS, ShareBar, ShareRow } from '../components/ShareBar';
import { WalletSelect } from '../components/WalletSelect';
import { calendarKey } from '../lib/day';
import { formatNumber } from '../lib/format';
import { CASH_STEP, roundCash, shareDone, shareErrors, sharePlan, type ShareRule } from '../lib/profitShare';
import { formatDay } from '../lib/reports';
import { recordShare, type useShareJournals } from '../lib/walletStore';
import { CASH_WALLET, isReserve, type Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';

type Props = {
  bizId: string;
  uid: string;
  month: string;
  /** "Januari" */
  label: string;
  /** Bulannya sudah lewat, jadi boleh dibagi. */
  ended: boolean;
  net: number;
  /** Ambil pribadi di bulan itu, di luar pembagian laba. */
  drawn: number;
  /** Bagian `drawn` dari ambil darurat bulan sebelumnya. */
  early: number;
  /** Untung dari bon bulan itu yang belum dibayar; null = belum dimuat. */
  unpaid: number | null;
  rule: ShareRule;
  wallets: Wallet[] | null;
  shared: ReturnType<typeof useShareJournals>;
};

/** Kartu Pembagian laba di Laporan → Bulan, hanya pemilik (docs/design/pembagian-laba/draf.png). */
export function ProfitShareCard(p: Props) {
  const { month, label, ended, net, drawn, early, unpaid, rule, wallets, shared } = p;
  const [open, setOpen] = useState(false);
  const done = shareDone(month, shared.journals ?? []);
  const saved = wallets?.find((w) => w.id === rule.reserveTo && isReserve(w));

  if (done) {
    const personal = done.personal + drawn;
    const value = { capital: done.capital, personal, reserve: done.reserve };
    return (
      <Frame status={`Dibagi ${formatDay(calendarKey(new Date(done.at)))}`}>
        <ShareBar value={value} />
        {SHARE_PARTS.map((s) => (
          <ShareRow key={s.key} part={s} sub={s.key === 'personal' && drawn ? `${formatNumber(drawn)} sudah diambil sebelum dibagi` : undefined}>
            <Text style={font(700, 14.5, value[s.key] < 0 ? colors.loss : colors.ink)}>{formatNumber(value[s.key])}</Text>
          </ShareRow>
        ))}
      </Frame>
    );
  }
  if (shared.error) return <Frame><Text style={font(600, 13, colors.loss)}>Data gagal dimuat: {shared.error}</Text></Frame>;
  if (unpaid === null || !wallets || !shared.journals) return <Frame><Text style={type.caption}>Memuat…</Text></Frame>;

  const plan = sharePlan(rule, { net, unpaid, drawn, reserveBalance: saved?.balance ?? null });
  if (!plan.base)
    return (
      <Frame>
        <Text style={type.caption}>{net > 0 ? 'Untungnya masih berupa bon. Bisa dibagi setelah bonnya dibayar.' : net < 0 ? 'Rugi, tidak ada yang dibagi.' : 'Belum ada untung untuk dibagi.'}</Text>
      </Frame>
    );

  // Jatahnya, bukan yang sudah diambil: dikurangi di baris bawahnya sampai ketemu sisanya (Nuril 2 Jan).
  const amount = { ...plan, personal: plan.personal - plan.over };
  const sub: Record<string, string | undefined> = {
    capital: plan.capital < 0 ? 'Yang diambil sudah memakan modal' : undefined,
    reserve: rule.cap && saved && saved.balance + plan.reserve >= rule.cap ? 'Sampai batas, sisanya jadi modal' : undefined,
  };
  return (
    <Frame status={ended ? 'Siap dibagi' : 'Perkiraan'}>
      {unpaid ? (
        <>
          <Line label="Untung bersih" value={net} />
          <Line label="Untung bon belum dibayar" value={-unpaid} />
          <Divider inset={0} />
          <Line label="Yang dibagi" value={plan.base} bold />
        </>
      ) : null}
      <ShareBar value={rule} />
      {SHARE_PARTS.map((s) => (
        <Fragment key={s.key}>
          <ShareRow part={s} percent={rule[s.key]} sub={sub[s.key]}>
            <Text style={font(700, 14.5, amount[s.key] < 0 ? colors.loss : colors.ink)}>{formatNumber(amount[s.key])}</Text>
          </ShareRow>
          {s.key === 'personal' && drawn ? (
            <View style={styles.taken}>
              <Line label="Sudah diambil" value={-drawn} />
              {plan.over ? <Line label="Lebih dari jatah, mengurangi modal" value={-plan.over} color={colors.loss} bold /> : <Line label="Sisa yang bisa diambil" value={plan.personalDue} color={colors.profit} bold />}
            </View>
          ) : null}
        </Fragment>
      ))}
      {early ? <Text style={type.caption}>Termasuk {formatNumber(early)} ambil darurat bulan sebelumnya.</Text> : null}
      {!ended ? (
        <Text style={type.caption}>{label} belum ditutup. Bisa dibagi mulai tanggal 1 jam 01.00.</Text>
      ) : !plan.personalDue && !plan.reserve ? (
        <Text style={type.caption}>Tidak ada uang yang perlu dipindah.</Text>
      ) : shared.sure ? (
        <PillButton title={`Bagi laba ${label}`} onPress={() => setOpen(true)} />
      ) : (
        <Text style={type.caption}>Sambungkan internet dulu untuk membagi laba.</Text>
      )}
      <SheetModal visible={open} onClose={() => setOpen(false)}>
        {open ? <SharePanel {...p} unpaid={unpaid} wallets={wallets} onClose={() => setOpen(false)} /> : null}
      </SheetModal>
    </Frame>
  );
}

function SharePanel({ bizId, uid, month, label, net, drawn, unpaid, rule, wallets, onClose }: Props & { unpaid: number; wallets: Wallet[]; onClose: () => void }) {
  const money = wallets.filter((w) => w.active && (w.id === CASH_WALLET || isReserve(w)));
  const places = wallets.filter(isReserve);
  const [fromId, setFrom] = useState<string | undefined>(money.find((w) => w.id === CASH_WALLET)?.id);
  const [reserveFromId, setReserveFrom] = useState(fromId);
  const [reserveToId, setReserveTo] = useState(places.find((w) => w.id === rule.reserveTo)?.id);
  const [tried, setTried] = useState(false);
  const saving = useRef(false);

  const from = money.find((w) => w.id === fromId);
  const reserveFrom = money.find((w) => w.id === reserveFromId);
  const reserveTo = places.find((w) => w.id === reserveToId);
  const exact = sharePlan(rule, { net, unpaid, drawn, reserveBalance: reserveTo?.balance ?? null });
  const plan = roundCash(exact, { personal: fromId === CASH_WALLET, reserve: reserveFromId === CASH_WALLET });
  const rounded = plan.capital - exact.capital;
  const errors = shareErrors(plan, from, reserveFrom, reserveTo);

  const save = () => {
    setTried(true);
    if (!plan.personalDue && !plan.reserve) return Alert.alert('Terlalu kecil untuk uang laci', `Jumlahnya di bawah ${formatNumber(CASH_STEP)}. Ambil dari rekening atau e-wallet.`);
    if (errors.personal || errors.reserve || saving.current) return;
    saving.current = true; // dua ketukan cepat = tetap satu pembagian
    recordShare(bizId, uid, { month, title: `Bagi laba ${label} ${month.slice(0, 4)}`, kept: plan.capital, personal: plan.personalDue, from, reserve: plan.reserve, reserveFrom, reserveTo }).catch(
      (e: Error) => Alert.alert('Server menolak pembagian laba', e.message),
    );
    onClose();
  };

  return (
    <SheetPanel title={`Bagi laba ${label}`} onClose={onClose} footer={<PillButton title="Catat pembagian" onPress={save} />}>
      {exact.personalDue ? (
        <Card>
          <Head title="Ambil pribadi" value={plan.personalDue} />
          <WalletSelect label="Diambil dari" wallets={money} value={fromId} onChange={setFrom} />
          <Problem text={tried ? errors.personal : undefined} />
        </Card>
      ) : null}
      {exact.reserve ? (
        <Card>
          <Head title="Dana cadangan" value={plan.reserve} />
          <WalletSelect label="Dipindah dari" wallets={money} value={reserveFromId} onChange={setReserveFrom} />
          <Divider />
          {places.length ? (
            <WalletSelect label="Ke" wallets={places} value={reserveToId} onChange={setReserveTo} />
          ) : (
            <Text style={[type.caption, styles.pad]}>Belum ada dompet untuk cadangan. Buat dulu di tab Dompet, jenis Bank atau E-wallet.</Text>
          )}
          <Problem text={tried ? errors.reserve : undefined} />
        </Card>
      ) : null}
      <Card>
        <Head title="Tanam modal" value={plan.capital} />
        <Text style={[type.caption, styles.pad]}>Tetap di usaha, tidak ada uang yang dipindah.{rounded ? ` Termasuk ${formatNumber(rounded)} dari pembulatan uang laci.` : ''}</Text>
      </Card>
      <Text style={[type.caption, styles.note]}>Satu bulan hanya bisa dibagi sekali. Periksa dulu.</Text>
    </SheetPanel>
  );
}

function Frame({ status, children }: { status?: string; children: React.ReactNode }) {
  return (
    <Card style={styles.card}>
      <View style={styles.line}>
        <Text style={[font(800, 15.5), styles.flex]}>Pembagian laba</Text>
        {status ? <Text style={font(500, 12.5, colors.muted)}>{status}</Text> : null}
      </View>
      {children}
    </Card>
  );
}

function Line({ label, value, bold, color = colors.ink }: { label: string; value: number; bold?: boolean; color?: string }) {
  return (
    <View style={styles.line}>
      <Text style={[font(bold && color !== colors.ink ? 700 : 500, 14, color), styles.flex]}>{label}</Text>
      <Text style={font(bold ? 800 : 500, 14, color)}>{formatNumber(value)}</Text>
    </View>
  );
}

function Head({ title, value }: { title: string; value: number }) {
  return (
    <View style={[styles.line, styles.head]}>
      <Text style={[font(700, 16), styles.flex]}>{title}</Text>
      <Text style={font(800, 16, value < 0 ? colors.loss : colors.ink)}>{formatNumber(value)}</Text>
    </View>
  );
}

const Problem = ({ text }: { text?: string }) => (text ? <Text style={[font(600, 12.5, colors.loss), styles.pad]}>{text}</Text> : null);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 24, padding: 16, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  taken: { paddingLeft: 22, gap: 8, marginTop: -4 },
  head: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  pad: { paddingHorizontal: 16, paddingBottom: 14 },
  note: { paddingHorizontal: 16 },
});
