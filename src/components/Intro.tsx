import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Sama persis dengan latar splash Android (app.json) dan latar ikon aplikasi. */
export const SPLASH_BG = '#101418';

/**
 * Layar pembuka setelah splash Android (video 42104: dulu splash hitam → "Memuat data usaha…" terang →
 * Penjualan, tiga pergantian = kedip). Latarnya sama dengan splash, jadi perpindahannya tak terlihat;
 * logo muncul halus, lalu begitu data usaha siap (`done`) seluruh layar memudar membuka aplikasi.
 * "Kurangi animasi" di HP dihormati oleh withTiming (langsung ke akhir).
 */
export function Intro({ done, onFinish }: { done: boolean; onFinish: () => void }) {
  const inn = useSharedValue(0);
  const out = useSharedValue(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    inn.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(setShown, true);
    });
  }, [inn]);

  useEffect(() => {
    if (!done || !shown) return;
    out.value = withTiming(1, { duration: 380, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onFinish);
    });
  }, [done, shown, out, onFinish]);

  const screen = useAnimatedStyle(() => ({ opacity: 1 - out.value }));
  const mark = useAnimatedStyle(() => ({
    opacity: inn.value,
    transform: [{ scale: 0.86 + 0.14 * inn.value + 0.1 * out.value }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, screen]}>
      <StatusBar style="light" />
      <Animated.Image source={require('../../assets/logo-mark.png')} style={[styles.mark, mark]} accessibilityLabel="KeudeQu" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SPLASH_BG, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 112, height: 112 },
});
