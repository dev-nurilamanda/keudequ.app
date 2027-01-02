import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useTabActive } from '../navigation/tabActive';
import { colors, pressedScale } from '../theme';
import { Pressable } from './Pressable';

export const DOTS = '••••••';
export type Eye = { see: boolean; toggle: () => void; open: () => void };

/** Saldo tertutup setiap layar dibuka (Nuril 2 Jan). Tertutup lagi saat pindah tab atau keluar aplikasi. */
export function useEye(): Eye {
  const [see, setSee] = useState(false);
  const active = useTabActive();
  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') setSee(false);
    });
    return () => {
      sub.remove();
      setSee(false);
    };
  }, [active]);
  return { see, toggle: () => setSee((v) => !v), open: () => setSee(true) };
}

export function EyeButton({ eye, color = colors.muted }: { eye: Eye; color?: string }) {
  return (
    <Pressable onPress={eye.toggle} hitSlop={12} accessibilityRole="button" accessibilityLabel={eye.see ? 'Sembunyikan saldo' : 'Lihat saldo'} style={({ pressed }) => pressed && pressedScale}>
      <Ionicons name={eye.see ? 'eye-outline' : 'eye-off-outline'} size={22} color={color} />
    </Pressable>
  );
}
