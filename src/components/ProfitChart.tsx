import { Canvas, DashPathEffect, Group, Line, LinearGradient, Path, vec } from '@shopify/react-native-skia';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { formatNumber } from '../lib/format';
import { dayTicks, fillDays, smoothPath, type DayNet } from '../lib/profitChart';
import { colors, font } from '../theme';

const HEIGHT = 156;
const TOP = 38; // ruang label hitam
const BOTTOM = 8;
const SIDE = 6;
const STROKE = 2.5;
const PILL = 124;
const TICK = 32;

const WEEKDAY = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
const weekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAY.format(new Date(y, m - 1, d));
};
const date = (day: string) => String(Number(day.slice(8)));
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));

/**
 * Garis untung per hari (Nuril 29 Des, draf 2: halus, tanpa bulatan). Garis putus-putus = 0, di bawahnya merah.
 * Sentuh atau geser mendatar untuk membaca satu hari; geser tegak tetap menggulir halaman.
 */
export function ProfitChart({ days }: { days: DayNet[] }) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const start = useRef({ x: 0, y: 0 });

  const list = useMemo(() => fillDays(days), [days]);
  const plot = useMemo(() => {
    if (!width || list.length < 2) return null;
    const step = (width - SIDE * 2) / (list.length - 1);
    const hi = Math.max(0, ...list.map((d) => d.net));
    const lo = Math.min(0, ...list.map((d) => d.net));
    const y = (v: number) => TOP + ((hi - v) / (hi - lo || 1)) * (HEIGHT - TOP - BOTTOM);
    const line = smoothPath(list.map((d, i) => [SIDE + i * step, y(d.net)] as const));
    const zero = y(0);
    return { step, zero, line, area: `${line}L${width - SIDE} ${zero}L${SIDE} ${zero}Z` };
  }, [width, list]);

  if (list.length < 2) return null; // satu hari belum bisa disebut naik atau turun

  const found = picked ? list.findIndex((d) => d.day === picked) : -1;
  const sel = found < 0 ? list.length - 1 : found;
  const x = plot ? SIDE + sel * plot.step : 0;
  const pick = (e: GestureResponderEvent) => {
    if (!plot) return;
    const i = Math.round((e.nativeEvent.locationX - SIDE) / plot.step);
    setPicked(list[clamp(i, list.length - 1)].day);
  };
  const cut = plot ? plot.zero + STROKE / 2 : 0; // garis yang menempel di 0 tetap hijau

  return (
    <View
      style={styles.box}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Grafik untung per hari. ${weekday(list[sel].day)} ${date(list[sel].day)}: ${formatNumber(list[sel].net)}. Angka tiap hari ada di daftar di bawahnya.`}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      }}
      onResponderMove={(e) => {
        const dx = Math.abs(e.nativeEvent.pageX - start.current.x);
        if (dx > 4 && dx > Math.abs(e.nativeEvent.pageY - start.current.y)) pick(e);
      }}
      onResponderRelease={pick}
    >
      {plot ? (
        <View pointerEvents="none">
          <Canvas style={styles.canvas}>
            <Group clip={{ x: 0, y: 0, width, height: plot.zero }}>
              <Path path={plot.area}>
                <LinearGradient start={vec(0, TOP)} end={vec(0, plot.zero)} colors={['rgba(61,220,151,0.38)', 'rgba(61,220,151,0)']} />
              </Path>
            </Group>
            <Line p1={vec(0, plot.zero)} p2={vec(width, plot.zero)} color="#C9D0D5" strokeWidth={1}>
              <DashPathEffect intervals={[3, 4]} />
            </Line>
            <Line p1={vec(x, TOP - 8)} p2={vec(x, HEIGHT)} color="rgba(16,20,24,0.18)" strokeWidth={1} />
            <Group clip={{ x: 0, y: 0, width, height: cut }}>
              <Path path={plot.line} style="stroke" strokeWidth={STROKE} strokeCap="round" color={colors.profit} />
            </Group>
            <Group clip={{ x: 0, y: cut, width, height: HEIGHT }}>
              <Path path={plot.line} style="stroke" strokeWidth={STROKE} strokeCap="round" color={colors.loss} />
            </Group>
          </Canvas>
          <View style={[styles.pill, { left: clamp(x - PILL / 2, width - PILL) }]}>
            <Text style={font(700, 12, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>
              {weekday(list[sel].day)} {date(list[sel].day)}
              {' · '}
              {formatNumber(list[sel].net)}
            </Text>
          </View>
          <View style={styles.ticks}>
            {dayTicks(list.length, sel).map((i) => (
              <Text
                key={i}
                style={[font(i === sel ? 700 : 500, 11, i === sel ? colors.ink : colors.muted), styles.tick, { left: clamp(SIDE + i * plot.step - TICK / 2, width - TICK) }]}
                numberOfLines={1}
              >
                {list.length <= 7 ? weekday(list[i].day) : date(list[i].day)}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT + 24, marginHorizontal: 16, marginTop: 4, marginBottom: 8 },
  canvas: { height: HEIGHT },
  pill: { position: 'absolute', top: 2, width: PILL, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  ticks: { height: 24 },
  tick: { position: 'absolute', top: 5, width: TICK, textAlign: 'center' },
});
