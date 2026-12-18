import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { formatNumber, formatRupiah } from '../lib/format';
import { addWallet, deleteWallet, moveBalance, setOpening, updateWallet } from '../lib/walletStore';
import { KIND_LABEL, validateMove, validateWallet, type Wallet, type WalletKind } from '../lib/wallets';
import { colors, font, type } from '../theme';

const KINDS: WalletKind[] = ['cash', 'bank', 'ewallet', 'server'];
export const KIND_ICON: Record<WalletKind, keyof typeof Ionicons.glyphMap> = {
  cash: 'cash-outline',
  bank: 'card-outline',
  ewallet: 'wallet-outline',
  server: 'phone-portrait-outline',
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
    setName(wallet?.name ?? '');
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
    else addWallet(bizId, uid, input, amount, wallets.length).catch(warn('Gagal menambah dompet'));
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
        <View style={styles.nameRow}>
          <Text style={font(500, 15)}>Nama</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="mis. DANA, BRI, Digipos"
            placeholderTextColor={colors.muted}
            maxLength={40}
            accessibilityLabel="Nama dompet"
            style={[font(700, 15), styles.nameInput]}
          />
        </View>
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
            <FormRow label="Saldo awal" hint="Uang yang ada sekarang">
              <MoneyInput value={opening} onChangeText={setOpeningAmt} accessibilityLabel="Saldo awal" />
            </FormRow>
          </>
        )}
        <Divider />
        <FormRow label="Peringatan saldo tipis" hint="Saldo di bawah angka ini ditandai merah. Kosongkan bila tak perlu">
          <MoneyInput value={lowAt} onChangeText={setLowAt} accessibilityLabel="Batas saldo menipis" />
        </FormRow>
        <Divider />
        <ToggleRow
          title="Bisa untuk bayar pelanggan"
          hint={
            isCash
              ? 'Tunai selalu bisa dipakai'
              : 'Pelanggan bisa membayar ke dompet ini (muncul di Pembayaran). Matikan bila tidak dipakai menerima uang'
          }
          value={isCash ? true : payable}
          onChange={isCash ? undefined : setPayable}
        />
        {isCash || kind === 'cash' ? null : (
          <>
            <Divider />
            <ToggleRow
              title="Bisa jadi sumber modal"
              hint="Muncul di pilihan Sumber modal produk. Modal yang terjual dipotong dari saldo dompet ini"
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
              hint="Dompet nonaktif disembunyikan; mutasinya tetap tersimpan"
              value={active}
              onChange={setActive}
            />
          </>
        ) : null}
      </Card>
      {needMove && cur ? (
        <Card>
          <PillPick label={`Saldo ${formatRupiah(cur.balance)} pindahkan ke`} wallets={targets} value={moveTo} onChange={setMoveTo} />
        </Card>
      ) : null}
      <Text style={[type.caption, styles.note]}>
        {needMove && cur
          ? `${cur.name} masih ${cur.balance > 0 ? 'berisi' : 'minus'} ${formatRupiah(Math.abs(cur.balance))}. Saldonya dipindah dulu (dicatat sebagai pindah saldo), baru dinonaktifkan, supaya Total tetap sesuai uang yang ada.`
          : wallet
          ? 'Saldo tidak diubah di sini. Saldo hanya berubah lewat mutasi (penjualan, pindah saldo).'
          : amount
            ? `Saldo awal ${formatRupiah(amount)} dicatat sebagai modal masuk, bukan pendapatan.`
            : 'Saldo awal dicatat sekali sebagai modal masuk, bukan pendapatan.'}
      </Text>
      {cur && !isCash ? (
        <PillButton
          title={busy ? 'Memeriksa…' : 'Hapus dompet'}
          variant="danger"
          disabled={busy}
          onPress={() => {
            if (cur.balance !== 0)
              return Alert.alert(
                'Belum bisa dihapus',
                `Saldo ${cur.name} masih ${formatRupiah(cur.balance)}. Pindahkan saldonya dulu, atau nonaktifkan dompet ini.`,
              );
            Alert.alert(
              `Hapus ${cur.name}?`,
              'Hanya dompet yang belum pernah punya mutasi yang bisa dihapus. Butuh sinyal untuk memeriksanya.',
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
                          `${cur.name} sudah punya mutasi. Menghapusnya membuat riwayat itu kehilangan dompetnya. Nonaktifkan saja: dompet disembunyikan, riwayatnya tetap utuh.`,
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

function ToggleRow({ title, hint, value, onChange }: { title: string; hint: string; value: boolean; onChange?: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <Text style={font(600, 15)}>{title}</Text>
        <Text style={font(500, 12, colors.muted)}>{hint}</Text>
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
      subtitle="Hitung uangnya sekarang, lalu isi di sini. Hanya sekali."
      onClose={onClose}
      footer={<PillButton title="Simpan saldo awal" onPress={save} />}
    >
      <Card>
        <FormRow label="Saldo sekarang">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Saldo awal" autoFocus />
        </FormRow>
      </Card>
      <Text style={[type.caption, styles.note]}>
        {n ? `${formatRupiah(n)} dicatat sebagai modal masuk, bukan pendapatan.` : 'Boleh 0 bila dompet memang kosong.'}
      </Text>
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

  useEffect(() => {
    if (!visible) return;
    setFrom(initialFrom);
    setTo(undefined);
    setAmt('');
    setFee('');
  }, [visible, initialFrom]);

  const a = Number(amt || 0);
  const f = Number(fee || 0);
  const fw = list.find((w) => w.id === from);
  const tw = list.find((w) => w.id === to);

  const save = () => {
    const err = validateMove(fw, tw, a, f);
    if (err || !fw || !tw) return Alert.alert('Periksa lagi', err ?? 'Pilih dompet.');
    moveBalance(bizId, uid, fw, tw, a, f).catch(warn('Gagal memindah saldo'));
    onDone(`${formatRupiah(a)} dipindah dari ${fw.name} ke ${tw.name}`);
  };

  const explain =
    fw && tw && a
      ? `${fw.name} −${formatNumber(a + f)} → ${tw.name} +${formatNumber(a)}.` +
        (f ? ` Biaya admin ${formatNumber(f)} dicatat sebagai beban.` : ' Total uang tidak berubah, jadi bukan pendapatan.')
      : 'Pindah saldo bukan pendapatan: uangmu hanya pindah tempat. Contoh: setor laci ke BSI, top-up Digipos.';

  return (
    <BottomSheet visible={visible} title="Pindah saldo" onClose={onClose} footer={<PillButton title="Pindahkan" onPress={save} />}>
      <Card>
        <PillPick label="Dari" wallets={list} value={from} onChange={setFrom} showBalance />
        <Divider />
        <PillPick label="Ke" wallets={list.filter((w) => w.id !== from)} value={to} onChange={setTo} />
        <Divider />
        <FormRow label="Jumlah">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah" />
        </FormRow>
        <Divider />
        <FormRow label="Biaya admin bank" hint="Boleh kosong">
          <MoneyInput value={fee} onChangeText={setFee} accessibilityLabel="Biaya admin bank" />
        </FormRow>
      </Card>
      <Text style={[type.caption, styles.note]}>{explain}</Text>
    </BottomSheet>
  );
}

function PillPick({
  label,
  wallets,
  value,
  onChange,
  showBalance,
}: {
  label: string;
  wallets: Wallet[];
  value?: string;
  onChange: (id: string) => void;
  showBalance?: boolean;
}) {
  const sel = wallets.find((w) => w.id === value);
  return (
    <View style={styles.block}>
      <View style={styles.pickHead}>
        <Text style={font(500, 13, colors.muted)}>{label}</Text>
        {showBalance && sel ? <Text style={font(500, 12.5, colors.muted)}>saldo {formatNumber(sel.balance)}</Text> : null}
      </View>
      <View style={styles.pills} accessibilityRole="radiogroup">
        {wallets.map((w) => {
          const on = w.id === value;
          return (
            <Pressable
              key={w.id}
              onPress={() => onChange(w.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.pill, on && styles.pillOn]}
            >
              {on ? <Ionicons name="checkmark" size={17} color="#FFFFFF" /> : null}
              <Text style={font(600, 14, on ? '#FFFFFF' : colors.ink)} numberOfLines={1}>{w.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  nameInput: { flex: 1, textAlign: 'right', paddingVertical: 12 },
  block: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 10 },
  seg: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: 26, padding: 4, gap: 4 },
  segItem: { flex: 1, height: 58, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2 },
  segOn: { backgroundColor: colors.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  note: { paddingHorizontal: 8 },
  pickHead: { flexDirection: 'row', justifyContent: 'space-between' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 15, borderRadius: 20, backgroundColor: colors.field, maxWidth: '100%' },
  pillOn: { backgroundColor: colors.ink },
});
