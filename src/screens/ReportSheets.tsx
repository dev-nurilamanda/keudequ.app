import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { WalletSelect } from '../components/WalletSelect';
import { validateSettle, type Bon } from '../lib/bon';
import { formatNumber, formatRupiah } from '../lib/format';
import { saleTitle } from '../lib/ledger';
import { formatDay } from '../lib/reports';
import { countDrawer, settleBon } from '../lib/walletStore';
import { CASH_WALLET, type Wallet } from '../lib/wallets';
import { colors, font } from '../theme';

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

/** Hitung fisik laci saat tutup. Selisih terlihat sebelum disimpan. */
export function CountSheet({
  visible,
  bizId,
  uid,
  book,
  current,
  at,
  onClose,
}: {
  visible: boolean;
  bizId: string;
  uid: string;
  /** Laci menurut catatan (sebelum penyesuaian hari itu). */
  book: number;
  /** Saldo laci sekarang (sesudah hitungan sebelumnya, bila ada). */
  current: number;
  at?: number;
  onClose: () => void;
}) {
  const [amt, setAmt] = useState('');
  useEffect(() => {
    if (visible) setAmt('');
  }, [visible]);
  const n = Number(amt || 0);
  const diff = n - book;
  const text = !amt ? ' ' : diff === 0 ? 'Cocok dengan catatan' : `${diff < 0 ? 'Kurang' : 'Lebih'} ${formatRupiah(Math.abs(diff))}`;

  const save = () => {
    const run = () => {
      countDrawer(bizId, uid, n, n - current, at).catch(warn('Gagal menyimpan hitungan'));
      onClose();
    };
    if (amt && diff === 0) return run();
    Alert.alert(
      !amt ? 'Laci kosong, Rp0?' : `${text} dari catatan`,
      'Cek dulu apakah ada transaksi, pengeluaran, atau uang pribadi yang belum dicatat. Kalau sudah yakin, selisihnya masuk untung bersih.',
      [
        { text: 'Cek dulu', style: 'cancel' },
        { text: 'Simpan', onPress: run },
      ],
    );
  };

  return (
    <BottomSheet visible={visible} title="Hitung uang di laci" onClose={onClose} footer={<PillButton title="Simpan hitungan" onPress={save} />}>
      <Card>
        <FormRow label="Menurut catatan">
          <Text style={font(700, 16)}>{formatNumber(book)}</Text>
        </FormRow>
        <Divider />
        <FormRow label="Hitung fisik">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Uang di laci, hitung fisik" autoFocus />
        </FormRow>
      </Card>
      <Text style={[font(700, 14, diff < 0 ? colors.loss : colors.profit), styles.note]}>{text}</Text>
    </BottomSheet>
  );
}

/** Terima pelunasan satu bon, boleh sebagian. */
export function SettleSheet({ bon, bizId, uid, wallets, onClose }: { bon: Bon | null; bizId: string; uid: string; wallets: Wallet[]; onClose: () => void }) {
  const list = wallets.filter((w) => w.active && (w.kind === 'cash' || w.payable));
  const [amt, setAmt] = useState('');
  const [wid, setWid] = useState<string>(CASH_WALLET);
  useEffect(() => {
    if (!bon) return;
    setAmt(String(bon.remaining));
    setWid(CASH_WALLET);
  }, [bon]);
  const n = Number(amt || 0);

  const save = () => {
    const w = list.find((x) => x.id === wid);
    const err = bon ? validateSettle(bon.remaining, n, w?.id) : null;
    if (err || !bon || !w) return Alert.alert('Periksa lagi', err ?? 'Pilih dompet.');
    settleBon(bizId, uid, bon.sale.id, w, n, `${bon.sale.debtor ?? ''} · ${saleTitle(bon.sale.items)}`).catch(warn('Gagal mencatat pelunasan'));
    onClose();
  };

  return (
    <BottomSheet
      visible={bon !== null}
      title={`Pelunasan ${bon?.sale.debtor ?? 'bon'}`}
      subtitle={bon ? `${saleTitle(bon.sale.items)} · ${formatDay(bon.sale.day)}` : undefined}
      onClose={onClose}
      footer={<PillButton title="Simpan pelunasan" onPress={save} />}
    >
      <Card>
        <FormRow label="Sisa bon">
          <Text style={font(700, 16)}>{formatNumber(bon?.remaining ?? 0)}</Text>
        </FormRow>
        <Divider />
        <FormRow label="Dibayar" info="Boleh sebagian. Uangnya bertambah, tapi untung tidak: untungnya sudah dihitung saat bon dibuat.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Jumlah dibayar" />
        </FormRow>
        <Divider />
        <WalletSelect label="Masuk ke" wallets={list} value={wid} onChange={setWid} />
      </Card>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ note: { paddingHorizontal: 16 } });
