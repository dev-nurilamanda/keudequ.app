import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Card } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { formatRupiah } from '../lib/format';
import { countDrawer } from '../lib/walletStore';

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

/** Hitung fisik laci saat tutup. Angka catatan sengaja tidak ditampilkan di sini (hitung tanpa mengintip). */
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

  const save = () => {
    const run = () => {
      const diff = n - book;
      countDrawer(bizId, uid, n, n - current, at).catch(warn('Gagal menyimpan hitungan'));
      onClose();
      if (diff)
        Alert.alert(
          `Laci ${diff < 0 ? 'kurang' : 'lebih'} ${formatRupiah(Math.abs(diff))}`,
          'Selisihnya sudah masuk untung bersih. Cek transaksi, pengeluaran (termasuk dompet yang dipilih), atau uang pribadi yang belum dicatat, lalu hitung ulang bila perlu.',
        );
    };
    if (n) return run();
    Alert.alert('Laci kosong, Rp0?', 'Simpan hanya kalau memang tidak ada uang di laci.', [
      { text: 'Kembali', style: 'cancel' },
      { text: 'Simpan Rp0', onPress: run },
    ]);
  };

  return (
    <BottomSheet visible={visible} title="Hitung uang di laci" onClose={onClose} footer={<PillButton title="Simpan hitungan" onPress={save} />}>
      <Card>
        <FormRow label="Hitung fisik" info="Hitung uangnya dulu sampai selesai. Angka catatan dan selisihnya baru muncul setelah disimpan.">
          <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Uang di laci, hitung fisik" autoFocus />
        </FormRow>
      </Card>
    </BottomSheet>
  );
}
