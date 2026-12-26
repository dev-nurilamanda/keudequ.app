import { useRef, useState, type ComponentRef } from 'react';
import { Alert, type ScrollView, StyleSheet, Text, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { CountTotal, PiecePad, PieceTable } from '../components/PieceCounter';
import { PillButton } from '../components/PillButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { cashLines, cashTotal, type Pieces } from '../lib/denominations';
import { formatRupiah } from '../lib/format';
import { countDrawer } from '../lib/walletStore';
import { font, type } from '../theme';

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

type Mode = 'pieces' | 'total';

type Props = {
  bizId: string;
  uid: string;
  /** Laci menurut catatan (sebelum penyesuaian hari itu). */
  book: number;
  /** Saldo laci sekarang (sesudah hitungan sebelumnya, bila ada). */
  current: number;
  onClose: () => void;
};

/** Hitung fisik laci, kapan saja. Angka catatan sengaja tidak ditampilkan di sini (hitung tanpa mengintip). */
export function CountSheet({ visible, ...props }: Props & { visible: boolean }) {
  const [asking, setAsking] = useState(false);
  const close = () => {
    setAsking(false);
    props.onClose();
  };
  return (
    // Tombol kembali HP di pertanyaan: kembali ke isian, bukan menutup lembar.
    <SheetModal visible={visible} onClose={close} onBack={asking ? () => setAsking(false) : undefined}>
      <CountForm {...props} onClose={close} asking={asking} setAsking={setAsking} />
    </SheetModal>
  );
}

/** Dipasang ulang tiap lembar dibuka, jadi isiannya selalu mulai kosong. */
function CountForm({ bizId, uid, book, current, onClose, asking, setAsking }: Props & { asking: boolean; setAsking: (on: boolean) => void }) {
  const [mode, setMode] = useState<Mode>('pieces');
  const [pieces, setPieces] = useState<Pieces>({});
  const [active, setActive] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [amt, setAmt] = useState('');
  const saved = useRef(false);
  const n = mode === 'pieces' ? cashTotal(pieces) : Number(amt || 0);

  const save = () => {
    if (saved.current) return; // ketuk dua kali = selisih tercatat dua kali
    saved.current = true;
    const diff = n - book;
    countDrawer(bizId, uid, n, n - current).catch(warn('Gagal menyimpan hitungan'));
    onClose();
    if (diff)
      Alert.alert(
        `Laci hari ini ${diff < 0 ? 'kurang' : 'lebih'} ${formatRupiah(Math.abs(diff))}`,
        'Selisihnya sudah masuk untung bersih. Cek transaksi, pengeluaran (termasuk dompet yang dipilih), atau uang pribadi yang belum dicatat, lalu hitung ulang bila perlu.',
      );
  };

  if (asking) {
    const lines = mode === 'pieces' ? cashLines(pieces).filter((l) => l.count) : [];
    return (
      <SheetPanel
        key="ask"
        title="Apakah hitungan ini sudah benar?"
        onClose={onClose}
        onBack={() => setAsking(false)}
        footer={
          <View style={styles.footer}>
            <PillButton title="Ya, sudah benar" onPress={save} />
            <PillButton title="Periksa lagi" variant="secondary" onPress={() => setAsking(false)} />
          </View>
        }
      >
        <Text style={[font(800, 30), styles.answer]} numberOfLines={1} adjustsFontSizeToFit>{formatRupiah(n)}</Text>
        {n ? null : <Text style={[type.caption, styles.center]}>Simpan hanya kalau memang tidak ada uang di laci.</Text>}
        {lines.length ? (
          <Card>
            {lines.map((l, i) => (
              <View key={l.value}>
                {i ? <Divider /> : null}
                <View style={[styles.row, styles.short]}>
                  <Text style={[font(600, 14.5), styles.flex]}>{`${formatRupiah(l.value)} × ${l.count}`}</Text>
                  <Text style={font(600, 14.5)}>{formatRupiah(l.total)}</Text>
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </SheetPanel>
    );
  }

  return (
    <SheetPanel
      key="count"
      title="Hitung uang di laci"
      scrollRef={scroll}
      onClose={onClose}
      footer={
        <>
          <CountTotal value={n} />
          {mode === 'pieces' ? (
            <PiecePad active={active} onActive={setActive} onChange={setPieces} doneLabel="Simpan hitungan" onDone={() => setAsking(true)} />
          ) : (
            <PillButton title="Simpan hitungan" onPress={() => setAsking(true)} />
          )}
        </>
      }
    >
      <SegmentedControl<Mode>
        options={[
          { value: 'pieces', label: 'Per pecahan' },
          { value: 'total', label: 'Ketik total' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'pieces' ? (
        <PieceTable pieces={pieces} active={active} onPick={setActive} scrollRef={scroll} />
      ) : (
        <Card>
          <FormRow label="Hitung fisik" info="Hitung uangnya dulu sampai selesai. Angka catatan dan selisihnya baru muncul setelah disimpan.">
            <MoneyInput value={amt} onChangeText={setAmt} accessibilityLabel="Uang di laci, hitung fisik" autoFocus />
          </FormRow>
        </Card>
      )}
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 48 },
  short: { minHeight: 40 },
  answer: { textAlign: 'center', paddingVertical: 8 },
  footer: { gap: 10 },
});
