import { useRef, useState, type ComponentRef } from 'react';
import { Alert, type ScrollView } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { CountTotal, PiecePad, PieceTable } from '../components/PieceCounter';
import { cashTotal, type Pieces } from '../lib/denominations';

/** Lainnya → Hitung uang (Nuril 26 Des): alat bantu untuk uang apa saja. Tidak menyimpan dan tidak mengubah catatan. */
export function MoneyCountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      <Counter onClose={onClose} />
    </SheetModal>
  );
}

function Counter({ onClose }: { onClose: () => void }) {
  const [pieces, setPieces] = useState<Pieces>({});
  const [active, setActive] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const total = cashTotal(pieces);
  const clear = () => {
    setPieces({});
    setActive(0);
  };
  // Tombolnya di tempat yang sama dengan "Lanjut": ketukan yang kebablasan tidak boleh menghapus hitungan.
  const again = () =>
    total
      ? Alert.alert('Hitung lagi dari kosong?', 'Hitungan yang sekarang akan dihapus.', [
          { text: 'Batal', style: 'cancel' },
          { text: 'Hitung lagi', onPress: clear },
        ])
      : clear();
  return (
    <SheetPanel
      title="Hitung uang"
      scrollRef={scroll}
      subtitle="Alat bantu saja, tidak mengubah catatan"
      onClose={onClose}
      footer={
        <>
          <CountTotal value={total} />
          <PiecePad active={active} onActive={setActive} onChange={setPieces} doneLabel="Hitung lagi" onDone={again} />
        </>
      }
    >
      <PieceTable pieces={pieces} active={active} onPick={setActive} scrollRef={scroll} />
    </SheetPanel>
  );
}
