import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

// Satu kincir di kotak 60 x 60. Koordinat ini sudah final.
const KINCIR =
  'M26.45 30.00L13.24 43.22L16.78 46.76L30.00 33.55L43.22 46.76L46.76 43.22L33.55 30.00L46.76 16.78L43.22 13.24L30.00 26.45L16.78 13.24L13.24 16.78ZM30.00 24.50A11.54 11.54 0 1 0 13.68 8.18L17.76 12.26A5.77 5.77 0 0 1 25.92 20.42ZM35.50 30.00A11.54 11.54 0 1 0 51.82 13.68L47.74 17.76A5.77 5.77 0 0 1 39.58 25.92ZM30.00 35.50A11.54 11.54 0 1 0 46.32 51.82L42.24 47.74A5.77 5.77 0 0 1 34.08 39.58ZM24.50 30.00A11.54 11.54 0 1 0 8.18 46.32L12.26 42.24A5.77 5.77 0 0 1 20.42 34.08Z';

const SISI = 6;
const batas = (n: number) => Math.max(0, Math.min(1, n));

// Lebih jelas di kanan atas, memudar ke kiri bawah.
const ubin = Array.from({ length: SISI * SISI }, (_, i) => {
  const kolom = i % SISI;
  const baris = Math.floor(i / SISI);
  const x = (kolom + 0.5) / SISI;
  const y = (baris + 0.5) / SISI;
  const pudar =
    0.034 + 0.118 * batas((x - 0.15) / 0.85) * batas(1.15 - y * 1.5);
  return { i, x: kolom * 60, y: baris * 60, pudar };
});

export const PolaHeader = React.memo(function PolaHeader() {
  const { width } = useWindowDimensions();
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.wadah]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={width} viewBox="0 0 360 360">
        {ubin.map(u => (
          <G key={u.i} x={u.x} y={u.y}>
            <Path d={KINCIR} fill="#94DBBE" fillOpacity={u.pudar} />
          </G>
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ wadah: { overflow: 'hidden' } });
