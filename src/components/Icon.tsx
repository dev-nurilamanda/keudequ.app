import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Rect } from 'react-native-svg';

export type IconName = keyof typeof Ionicons.glyphMap | 'rupiah';

// "Rp" Plus Jakarta Sans ExtraBold sebagai gambar, supaya tidak bergeser atau membesar mengikuti ukuran huruf HP.
const RP =
  'M6.56 15.2V8.5H9.13Q9.82 8.5 10.36 8.74Q10.89 8.98 11.2 9.46Q11.5 9.93 11.5 10.64Q11.5 11.32 11.19 11.8Q10.88 12.28 10.34 12.53L11.87 15.2H10.31L8.65 12.24L9.55 12.77H7.96V15.2ZM7.96 11.55H9.14Q9.44 11.55 9.65 11.44Q9.87 11.32 9.99 11.11Q10.11 10.91 10.11 10.64Q10.11 10.36 9.99 10.15Q9.87 9.94 9.65 9.83Q9.44 9.71 9.14 9.71H7.96ZM12.47 17V10.29H13.73V11.22L13.61 10.95Q13.85 10.58 14.27 10.38Q14.69 10.18 15.23 10.18Q15.93 10.18 16.5 10.52Q17.07 10.86 17.4 11.44Q17.73 12.02 17.73 12.74Q17.73 13.45 17.4 14.04Q17.08 14.62 16.51 14.97Q15.94 15.31 15.22 15.31Q14.72 15.31 14.29 15.12Q13.86 14.94 13.6 14.58L13.82 14.3V17ZM15.06 14.09Q15.44 14.09 15.73 13.92Q16.01 13.75 16.18 13.45Q16.34 13.14 16.34 12.74Q16.34 12.35 16.18 12.05Q16.01 11.74 15.73 11.57Q15.44 11.39 15.06 11.39Q14.7 11.39 14.42 11.56Q14.13 11.73 13.98 12.04Q13.82 12.35 13.82 12.74Q13.82 13.14 13.98 13.45Q14.13 13.75 14.42 13.92Q14.7 14.09 15.06 14.09Z';

/** Ikon aplikasi. `rupiah` = lembar uang Rp untuk uang tunai: ikon uang bawaan mirip dolar (Nuril 2 Jan). */
export function Icon({ name, size, color }: { name: IconName; size: number; color: string }) {
  if (name !== 'rupiah') return <Ionicons name={name} size={size} color={color} />;
  // Lembarannya lebih lebar dari ikon lain supaya "Rp" terbaca, tapi tempatnya tetap `size`: tulisan di sebelahnya sejajar.
  const side = Math.round(size * 1.26);
  return (
    <Svg width={side} height={side} viewBox="0 0 24 24" style={{ margin: (size - side) / 2 }}>
      <Rect x={1.5} y={5} width={21} height={14} rx={3} fill="none" stroke={color} strokeWidth={1.6} />
      <Path d={RP} fill={color} />
    </Svg>
  );
}
