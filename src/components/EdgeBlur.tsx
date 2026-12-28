import { requireNativeView } from 'expo';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type Props = {
  /** Tinggi area blur dari bawah (dp); 0 = tanpa blur. */
  edge: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Isi yang makin kabur ke bawah, tanpa garis batas. Komponen Android sendiri: modules/edge-blur. */
export const EdgeBlur = requireNativeView<Props>('EdgeBlur');
