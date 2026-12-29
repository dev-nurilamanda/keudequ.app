import { Canvas, Picture, Skia, createPicture, type SkPicture } from '@shopify/react-native-skia';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { BODY, NAME, STRIPS } from '../screens/login/logoPaths';
import { INTRO_END, drawIntro, type LogoName, type LogoPaths } from '../screens/login/scene';

/** Sama persis dengan latar splash Android (app.json) dan latar ikon aplikasi. */
export const SPLASH_BG = '#101418';

/** Logo utuh ditahan sebentar sebelum memudar, supaya mata sempat menangkapnya. */
const HOLD = 0.1;

/**
 * Layar pembuka setelah splash Android. Gambar pertamanya sama dengan splash (kerangka logo, tak terlihat berganti),
 * lalu tenda jatuh, mint mengisi, cahaya naik, dan nama muncul dalam ±1,2 detik (Skia, thread UI).
 * Animasi selalu selesai dulu; baru setelah data usaha siap (`done`) layar memudar membuka aplikasi.
 * "Kurangi animasi" di HP: logo langsung utuh, tanpa gerak.
 */
export function Intro({ done, onBuilt, onFinish }: { done: boolean; /** Logo sudah utuh dan diam: boleh mulai kerja berat. */ onBuilt: () => void; onFinish: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const reduced = useReducedMotion();
  const paths = useMemo<LogoPaths>(
    () => ({
      body: Skia.Path.MakeFromSVGString(BODY)!,
      strips: STRIPS.map(([d, color, path]) => [d, color, Skia.Path.MakeFromSVGString(path)!] as const),
    }),
    [],
  );
  const name = useMemo<LogoName>(() => NAME.map(([x, path]) => [x, Skia.Path.MakeFromSVGString(path)!] as const), []);
  const first = useMemo(() => createPicture((c) => drawIntro(c, paths, name, 0, W, H)), [paths, name, W, H]);
  const picture = useSharedValue<SkPicture>(first);
  const clock = useSharedValue(0);
  const built = useSharedValue(false);
  const out = useSharedValue(0);
  const [complete, setComplete] = useState(false);

  useFrameCallback((info) => {
    'worklet';
    if (built.value) return; // logo sudah utuh: gambar terakhir tetap dipakai, tanpa kerja per frame
    const dt = Math.min(1 / 30, (info.timeSincePreviousFrame ?? 16) / 1000);
    clock.value += dt;
    const t = reduced ? INTRO_END : Math.min(clock.value, INTRO_END);
    picture.value = createPicture((canvas) => drawIntro(canvas, paths, name, t, W, H));
    if (t >= INTRO_END && clock.value >= (reduced ? 0 : INTRO_END + HOLD)) {
      built.value = true;
      scheduleOnRN(setComplete, true);
    }
  });

  useEffect(() => {
    if (complete) onBuilt();
  }, [complete, onBuilt]);

  useEffect(() => {
    if (!done || !complete) return;
    out.value = withTiming(1, { duration: 360, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onFinish);
    });
  }, [done, complete, out, onFinish]);

  const screen = useAnimatedStyle(() => ({
    opacity: 1 - out.value,
    transform: [{ scale: 1 + 0.06 * out.value }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, screen]} accessibilityLabel="KeudeQu">
      <StatusBar style="light" />
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SPLASH_BG },
});
