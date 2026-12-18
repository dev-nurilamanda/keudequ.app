import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * true selama keyboard terbuka. Dipakai untuk membuang jarak navigasi (inset bawah) di bawah tombol
 * saat keyboard naik: tanpa ini ada celah kosong antara tombol dan keyboard (video Nuril, build #35).
 */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

/** Tutup keyboard dulu, BARU jalankan `then` — supaya lembar yang dibuka tidak diukur dengan ruang sisa keyboard. */
export function afterKeyboardHides(then: () => void) {
  if (!Keyboard.isVisible()) return then();
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    sub.remove();
    clearTimeout(t);
    then();
  };
  const sub = Keyboard.addListener('keyboardDidHide', run);
  const t = setTimeout(run, 500); // cadangan bila event tidak datang
  Keyboard.dismiss();
}
