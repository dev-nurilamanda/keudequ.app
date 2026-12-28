import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { InfoLabel } from '../components/InfoTip';
import { SegmentedControl } from '../components/SegmentedControl';
import { PlatformSelect } from '../components/PlatformSelect';
import { WalletSelect } from '../components/WalletSelect';
import { PillButton } from '../components/PillButton';
import { formatNumber, formatRupiah } from '../lib/format';
import { findPlatform } from '../lib/platforms';
import { addWallet, deleteWallet, moveBalance, ownerMoney, setOpening, updateWallet } from '../lib/walletStore';
import { KIND_LABEL, STOCK_WALLET, feeTaker, validateMove, validateOwner, validateWallet, type OwnerMode, type Wallet, type WalletKind } from '../lib/wallets';
import { colors, font, type } from '../theme';

const KINDS: WalletKind[] = ['cash', 'bank', 'ewallet', 'server', 'goods'];
export const KIND_ICON: Record<WalletKind, keyof typeof Ionicons.glyphMap> = {
  cash: 'cash-outline',
  bank: 'card-outline',
  ewallet: 'wallet-outline',
  server: 'phone-portrait-outline',
  goods: 'cube-outline',
};

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

/** Tambah / ubah dompet (docs/design/dompet/4-tambah-dompet.png). */
export function WalletFormSheet({
  visible,
  bizId,
  uid,
  wallet,
  wallets,
  onClose,
}: {
  visible: boolean;
  bizId: string;
  uid: string;
  /** null = tambah baru. */
  wallet: Wallet | null;
  wallets: Wallet[];
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WalletKind>('bank');
  const [opening, setOpeningAmt] = useState('');
  const [lowAt, setLowAt] = useState('');
  const [payable, setPayable] = useState(false);
  const [source, setSource] = useState(false);
  const [active, setActive] = useState(true);
  const [moveTo, setMoveTo] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    // Dompet lama dengan tulisan tidak resmi ("Dana") langsung tampil dengan nama resmi ("DANA").
    const official = wallet && (wallet.kind === 'bank' || wallet.kind === 'ewallet') ? findPlatform(wallet.name)?.name : undefined;
    setName(official ?? wallet?.name ?? '');
    setKind(wallet?.kind ?? 'bank');
    setOpeningAmt('');
    setLowAt(wallet?.lowAt ? String(wallet.lowAt) : '');
    setPayable(wallet?.payable ?? false);
    setSource(wallet?.source ?? false);
    setActive(wallet?.active ?? true);
    setMoveTo(undefined);
    setBusy(false);
  }, [visible, wallet]);

  const isCash = wallet?.id === 'cash';
  // Saldo terbaru (yang dibawa `wallet` bisa basi bila ada penjualan saat lembar terbuka).
  const cur = wallet ? (wallets.find((x) => x.id === wallet.id) ?? wallet) : null;
  const needMove = !!cur && cur.active && !active && cur.balance !== 0;
  const targets = wallets.filter((x) => x.active && x.id !== wallet?.id);
  const amount = Number(opening || 0);

  const save = () => {
    const err = validateWallet({ name }, wallets, wallet?.id);
    if (err) return Alert.alert('Periksa lagi', err);
    const input = { name, kind, payable, source, lowAt: Number(lowAt || 0) };
    const target = targets.find((x) => x.id === moveTo);
    if (needMove && !target) return Alert.alert('Saldo masih ada', `Pilih dompet tujuan untuk ${formatRupiah(cur!.balance)} yang tersisa.`);
    if (cur) updateWallet(bizId, uid, cur, { ...input, active }, needMove ? target : undefined).catch(warn('Gagal menyimpan dompet'));
    else addWallet(bizId, uid, input, amount, wallets).catch(warn('Gagal menambah dompet'));
    onClose(); // tersimpan di HP dulu, terkirim saat ada sinyal
  };

  return (
    <BottomSheet
      visible={visible}
      title={wallet ? 'Ubah dompet' : 'Tambah dompet'}
      onClose={onClose}
      footer={<PillButton title="Simpan dompet" onPress={save} />}
    >
      <Card>
        {kind === 'bank' || kind === 'ewallet' ? (
          <PlatformSelect label="Nama" kind={kind} value={name} onChange={setName} />
        ) : (
          <View style={styles.nameRow}>
            <Text style={font(500, 15)}>Nama</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={kind === 'server' ? 'mis. Digipos, WeKios' : kind === 'goods' ? `mis. ${STOCK_WALLET}` : 'mis. Laci tunai'}
              placeholderTextColor={colors.muted}
              maxLength={40}
              accessibilityLabel="Nama dompet"
              style={[font(700, 15), styles.nameInput]}
            />
          </View>
        )}
        <Divider />
        <View style={styles.block}>
          <Text style={font(500, 15)}>Jenis</Text>
          <View style={styles.seg} accessibilityRole="radiogroup">
            {KINDS.map((k) => {
              const on = k === kind;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    if (isCash) return;
                    setKind(k);
                    // Ganti jenis: nama resmi jenis lain dikosongkan (DANA bukan bank).
                    const p = findPlatform(name);
                    const kept = (p && p.kind !== k) || (k !== 'goods' && name === STOCK_WALLET) ? '' : name;
                    setName(k === 'goods' && !kept.trim() ? STOCK_WALLET : kept);
                    // Dompet baru: Server pulsa biasanya sumber modal; jenis lain tidak, kecuali kamu nyalakan.
                    if (!wallet) setSource(k === 'server');
                  }}
                  disabled={isCash && !on}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled: isCash && !on }}
                  accessibilityLabel={KIND_LABEL[k]}
                  style={[styles.segItem, on && styles.segOn]}
                >
                  <Ionicons name={KIND_ICON[k]} size={19} color={on ? '#FFFFFF' : colors.muted} />
                  <Text style={font(600, 12.5, on ? '#FFFFFF' : colors.muted)}>{KIND_LABEL[k]}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {wallet ? null : (
          <>
            <Divider />
            <FormRow
              label="Saldo awal"
              info={
                kind === 'goods'
                  ? 'Isi hanya bila barangnya sudah ada sebelum memakai aplikasi. Barang yang dibeli dengan uang usaha: kosongkan, lalu catat lewat Pindah saldo supaya modal tidak terhitung dua kali.'
                  : undefined
              }
            >
              <MoneyInput value={opening} onChangeText={setOpeningAmt} accessibilityLabel="Saldo awal" />
            </FormRow>
          </>
        )}
        <Divider />
        <FormRow label="Batas saldo tipis">
          <MoneyInput value={lowAt} onChangeText={setLowAt} accessibilityLabel="Batas saldo menipis" />
        </FormRow>
        {kind === 'goods' ? null : (
          <>
            <Divider />
            <ToggleRow
              title="Terima pembayaran"
              value={isCash ? true : payable}
              onChange={isCash ? undefined : setPayable}
            />
          </>
        )}
        {isCash || kind === 'cash' || kind === 'goods' ? null : (
          <>
            <Divider />
            <ToggleRow
              title="Sumber modal"
              info="Bisa dipilih sebagai sumber modal produk. Modal yang terjual dipotong dari saldo dompet ini."
              value={source}
              onChange={setSource}
            />
          </>
        )}
        {wallet && !isCash ? (
          <>
            <Divider />
            <ToggleRow
              title="Aktif"
              value={active}
              onChange={setActive}
            />
          </>
        ) : null}
      </Card>
      {needMove && cur ? (
        <Card>
          <WalletSelect label={`Sisa ${formatRupiah(cur.balance)} ke`} wallets={targets} value={moveTo} onChange={setMoveTo} />
        </Card>
      ) : null}
      {cur && !isCash ? (
        <PillButton
          title={busy ? 'Memeriksa…' : 'Hapus dompet'}
          variant="danger"
          disabled={busy}
          onPress={() => {
            if (cur.balance !== 0)
              return Alert.alert(
                'Belum bisa dihapus',
                `Saldo ${cur.name} masih ${formatRupiah(cur.balance)}. Pindahkan dulu, atau nonaktifkan.`,
              );
            Alert.alert(
              `Hapus ${cur.name}?`,
              'Hanya bisa bila dompet ini belum punya mutasi. Butuh sinyal.',
              [
                { text: 'Batal', style: 'cancel' },
                {
                  text: 'Hapus',
                  style: 'destructive',
                  onPress: () => {
                    setBusy(true);
                    deleteWallet(bizId, cur)
                      .then((r) => {
                        setBusy(false);
                        if (r === 'deleted') return onClose();
                        Alert.alert(
                          'Tidak bisa dihapus',
                          `${cur.name} sudah punya mutasi. Nonaktifkan saja, riwayatnya tetap ada.`,
                        );
                      })
                      .catch((e: Error) => {
                        setBusy(false);
                        Alert.alert('Gagal menghapus', /unavailable|offline|network/i.test(e.message) ? 'Tidak ada sinyal. Coba lagi saat online.' : e.message);
                      });
                  },
                },
              ],
            );
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

function ToggleRow({ title, info, value, onChange }: { title: string; info?: string; value: boolean; onChange?: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <InfoLabel label={title} info={info} />
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={!onChange}
        accessibilityLabel={title}
        trackColor={{ true: colors.profit, false: '#C9CED3' }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

/** Isi saldo awal dompet bawaan (Laci tunai & akun lama), sekali saja. */
export function OpeningSheet({ visible, bizId, uid, wallet, onClose }: { visible: boolean; bizId: string; uid: string; wallet: Wallet | null; onClose: () => void }) {
  const [amt, setAmt] = useState('');
  useEffect(() => {
    if (visible) setAmt('');
  }, [visible]);
  const n = Number(amt || 0);
  const save = () => {
    if (!wallet) return;
    setOpening(bizId, uid, wallet, n).catch(warn('Gagal menyimpan saldo awal'));
    onClose();
  };
  return (
    <BottomSheet
      visible={visible}
      title={`Saldo awal ${wallet?.name ?? ''}`}
      onClose={onClose}
      footer={<PillButton title={n > 0 ? 'Simpan saldo awal' : 'Kosong, mulai dari Rp0'} onPress={save} />}
    >
      <Card>
        <FormRow label="Saldo sekarang" info="Hitung uangnya sekarang lalu isi sekali. Dicatat sebagai modal masuk, bukan pendapatan. Kalau dompetnya memang kosong, biarkan Rp0.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Saldo awal" autoFocus />
        </FormRow>
      </Card>
    </BottomSheet>
  );
}

/** Pindah saldo antar-dompet (docs/design/dompet/3-pindah-saldo.png). */
export function MoveSheet({
  visible,
  bizId,
  uid,
  wallets,
  initialFrom,
  onClose,
  onDone,
}: {
  visible: boolean;
  bizId: string;
  uid: string;
  wallets: Wallet[];
  initialFrom?: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const list = wallets.filter((w) => w.active);
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [amt, setAmt] = useState('');
  const [fee, setFee] = useState('');
  const [side, setSide] = useState<'from' | 'to' | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!visible) return;
    setFrom(initialFrom);
    setTo(undefined);
    setAmt('');
    setFee('');
    setSide(null);
    setNote('');
  }, [visible, initialFrom]);

  const a = Number(amt || 0);
  const f = Number(fee || 0);
  const fw = list.find((w) => w.id === from);
  const tw = list.find((w) => w.id === to);
  const takers = [
    { side: 'from' as const, name: feeTaker(fw, 'Asal') },
    { side: 'to' as const, name: feeTaker(tw, 'Tujuan') },
  ];

  const save = () => {
    const err = validateMove(fw, tw, a, f);
    if (err || !fw || !tw) return Alert.alert('Periksa lagi', err ?? 'Pilih dompet.');
    moveBalance(bizId, uid, fw, tw, a, f, note, takers.find((t) => t.side === side)?.name).catch(warn('Gagal memindah saldo'));
    onDone(`${formatRupiah(a)} dipindah dari ${fw.name} ke ${tw.name}`);
  };

  // Pratinjau angka saja; konsepnya ada di balik ⓘ.
  // Selalu ada isinya supaya lembar tidak melompat saat jumlah kosong ↔ terisi (video 42238).
  const preview = fw && tw ? (a ? `${fw.name} −${formatNumber(a + f)}  →  ${tw.name} +${formatNumber(a)}` : `${fw.name}  →  ${tw.name}`) : ' ';

  return (
    <BottomSheet visible={visible} title="Pindah saldo" onClose={onClose} footer={<PillButton title="Pindahkan" onPress={save} />}>
      <Card>
        <WalletSelect label="Dari" wallets={list} value={from} onChange={setFrom} />
        <Divider />
        <WalletSelect label="Ke" wallets={list.filter((w) => w.id !== from)} value={to} onChange={setTo} />
        <Divider />
        <FormRow label="Jumlah" info="Pindah saldo bukan pendapatan: uangmu hanya pindah tempat. Contoh: setor laci ke BSI, top-up Digipos.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah" />
        </FormRow>
        <Divider />
        <FormRow label="Biaya admin">
          <MoneyInput value={fee} onChangeText={setFee} accessibilityLabel="Biaya admin" />
        </FormRow>
        <Divider />
        {/* Selalu ada tempatnya, redup sampai biaya diisi: lembar tidak melompat saat mengetik. */}
        <View style={[styles.takerRow, !f && styles.takerOff]}>
          <Text style={font(500, 15)}>Dipotong oleh</Text>
          <View style={styles.takers}>
            {takers.map((t) => {
              const on = !!f && side === t.side;
              return (
                <Pressable
                  key={t.side}
                  disabled={!f}
                  onPress={() => setSide(on ? null : t.side)}
                  accessibilityRole="radio"
                  accessibilityLabel={`Dipotong oleh ${t.name}`}
                  accessibilityState={{ selected: on, disabled: !f }}
                  style={[styles.taker, on && styles.segOn]}
                >
                  <Text style={font(600, 13, on ? '#FFFFFF' : colors.ink)} numberOfLines={1}>{t.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Catatan (opsional), mis. Setor hasil jualan"
        placeholderTextColor={colors.muted}
        maxLength={200}
        accessibilityLabel="Catatan pindah saldo"
        style={[font(500, 15), styles.noteInput]}
      />
      <Text style={[type.caption, styles.note]}>{preview}</Text>
    </BottomSheet>
  );
}

const OWNER_OPTIONS: { value: OwnerMode; label: string }[] = [
  { value: 'capital', label: 'Tambah modal' },
  { value: 'drawing', label: 'Ambil pribadi' },
];

/**
 * Uang pemilik (docs/design/dompet/prive-draf2.png): Tambah modal | Ambil pribadi.
 * Keduanya bukan pendapatan dan bukan beban, jadi untung tidak berubah.
 */
export function OwnerMoneySheet({
  visible,
  bizId,
  uid,
  wallets,
  initialWallet,
  onClose,
  onDone,
}: {
  visible: boolean;
  bizId: string;
  uid: string;
  wallets: Wallet[];
  initialWallet?: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const list = wallets.filter((w) => w.active);
  const [mode, setMode] = useState<OwnerMode>('capital');
  const [wid, setWid] = useState<string | undefined>();
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!visible) return;
    setMode('capital');
    setWid(initialWallet ?? list.find((w) => w.kind === 'cash')?.id);
    setAmt('');
    setNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialWallet]);

  const a = Number(amt || 0);
  const w = list.find((x) => x.id === wid);
  const capital = mode === 'capital';
  const short = !capital && w && a > w.balance;

  const save = () => {
    const err = validateOwner(w, a);
    if (err || !w) return Alert.alert('Periksa lagi', err ?? 'Pilih dompet.');
    ownerMoney(bizId, uid, w, mode, a, note).catch(warn('Gagal menyimpan'));
    onDone(capital ? `Modal ${formatRupiah(a)} masuk ke ${w.name}` : `${formatRupiah(a)} diambil dari ${w.name}`);
  };

  // Selalu ada isinya (tanpa angka bila jumlah kosong): baris ini muncul-hilang dulu membuat
  // seluruh lembar melompat naik-turun tiap kotak kosong ↔ terisi (video 42238).
  const preview = w
    ? capital
      ? `${w.name} ${a ? `+${formatNumber(a)} ` : ''}· bukan pendapatan`
      : `${w.name} ${a ? `−${formatNumber(a)} ` : ''}· untung tidak berubah`
    : ' ';

  return (
    <BottomSheet visible={visible} title="Uang pemilik" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} />}>
      <SegmentedControl options={OWNER_OPTIONS} value={mode} onChange={setMode} />
      <Card>
        <WalletSelect label={capital ? 'Masuk ke' : 'Diambil dari'} wallets={list} value={wid} onChange={setWid} />
        {short ? (
          <Text style={[font(600, 13, colors.loss), styles.warn]}>Saldo {w.name} hanya {formatRupiah(w.balance)}.</Text>
        ) : null}
        <Divider />
        <FormRow
          label="Jumlah"
          info={
            capital
              ? 'Tambah modal: uang pribadimu masuk ke usaha. Bukan pendapatan, jadi untung tidak bertambah.'
              : 'Ambil pribadi (prive): uang usaha dipakai untuk keperluanmu. Bukan beban, jadi untung tidak berkurang; saldo dompet yang berkurang.'
          }
        >
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah" />
        </FormRow>
      </Card>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Catatan (opsional)"
        placeholderTextColor={colors.muted}
        maxLength={200}
        style={[font(500, 15), styles.noteInput]}
      />
      <Text style={[type.caption, styles.note]}>{preview}</Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  warn: { paddingHorizontal: 16, paddingBottom: 14 },
  noteInput: { height: 52, borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 20, paddingVertical: 0 },
  flex: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  nameInput: { flex: 1, textAlign: 'right', paddingVertical: 12 },
  block: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 10 },
  seg: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: 26, padding: 4, gap: 4 },
  segItem: { flex: 1, height: 58, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2 },
  takerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 },
  takerOff: { opacity: 0.4 },
  takers: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  taker: { flexShrink: 1, height: 40, borderRadius: 20, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  segOn: { backgroundColor: colors.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  note: { paddingHorizontal: 8 },
});
