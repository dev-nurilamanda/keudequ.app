import { Canvas, Group, Path, Picture, Skia, createPicture, type SkPicture } from '@shopify/react-native-skia';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import { Pressable } from '../components/Pressable';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { fonts } from '../theme';
import { BODY, STRIPS } from './login/logoPaths';
import { C, T, clamp, drawScene, eRise, stepWater, type Box, type LogoPaths } from './login/scene';

/** Hasil login yang ditampilkan di halaman. */
export type LoginResult = 'success' | 'cancelled' | 'offline' | 'error';
type State = 'idle' | 'loading' | LoginResult;

type Props = {
  /** Jalankan login Google; kembalikan hasilnya untuk animasi & pesan di halaman. */
  onLogin: () => Promise<LoginResult>;
  buildLabel: string;
};

const NOTES: Record<State, string> = {
  idle: '',
  loading: 'Menunggu akun Google…',
  success: 'Berhasil masuk.',
  cancelled: 'Masuk dibatalkan. Coba lagi.',
  offline: 'Tidak ada internet. Sambungkan dulu.',
  error: 'Google belum merespons. Coba sebentar lagi.',
};

/** Ukuran & posisi yang dibutuhkan gambar, dalam koordinat layar. */
type Geo = { W: number; H: number; home: Box; tide: number };

/**
 * Halaman masuk = desain Nuril (docs/brand/login-desain-nuril.html).
 * Animasinya digambar Skia di thread UI (lihat login/scene.ts); teks & tombol adalah komponen native,
 * jadi tidak ada WebView dan tidak bergantung pada versi WebView di HP pengguna.
 */
export function LoginScreen({ onLogin, buildLabel }: Props) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduced = useReducedMotion();

  const paths = useMemo<LogoPaths>(
    () => ({
      body: Skia.Path.MakeFromSVGString(BODY)!,
      strips: STRIPS.map(([d, color, path]) => [d, color, Skia.Path.MakeFromSVGString(path)!] as const),
    }),
    [],
  );

  // --- Nilai yang dibaca tiap frame (thread UI) ---
  const geo = useSharedValue<Geo | null>(null);
  const started = useSharedValue(false);
  const clock = useSharedValue<number>(T.start);
  const time = useSharedValue(0);
  const level = useSharedValue(1.04);
  const slosh = useSharedValue(0);
  const busy = useSharedValue(false);
  const still = useSharedValue(false);
  const forced = useSharedValue(false);
  const shownUI = useSharedValue(false);
  // Gambar pertama = splash Android (kerangka logo), supaya pergantiannya tidak terlihat.
  const first = useMemo(() => {
    const none = { x: 0, y: 0, w: 0 };
    const scene = { t: T.start, W: win.width, H: win.height, home: none, tide: 0, level: 0, slosh: 0, still: true };
    return createPicture((c) => drawScene(c, paths, scene));
  }, [paths, win.width, win.height]);
  const picture = useSharedValue<SkPicture>(first);

  const [shown, setShown] = useState(false);
  const [state, setState] = useState<State>('idle');
  const run = useRef(0);

  useEffect(() => {
    still.value = reduced;
  }, [reduced, still]);
  useEffect(() => {
    busy.value = state === 'loading';
  }, [state, busy]);

  useFrameCallback((info) => {
    'worklet';
    const g = geo.value;
    if (!g || !started.value) return;
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    clock.value += Math.min(dt, 1 / 30); // frame yang terlambat tidak membuat animasi melompat
    const calm = still.value && !forced.value;
    const t = calm ? T.end + 1 : clock.value;
    time.value = t;
    if (t >= T.wave[0]) {
      const w = stepWater(level.value, slosh.value, busy.value, t, dt);
      level.value = calm ? (busy.value ? 0.5 : 1.04) : w.level;
      slosh.value = w.slosh;
    }
    const scene = { t, W: g.W, H: g.H, home: g.home, tide: g.tide, level: level.value, slosh: slosh.value, still: calm };
    picture.value = createPicture((canvas) => drawScene(canvas, paths, scene));
    if (!shownUI.value && t >= T.ui) {
      shownUI.value = true;
      scheduleOnRN(setShown, true);
    }
  });

  // --- Ukuran layar & posisi elemen → geo ---
  const box = useRef<Record<'root' | 'content' | 'top' | 'slot' | 'bottom', LayoutRectangle | null>>({
    root: null,
    content: null,
    top: null,
    slot: null,
    bottom: null,
  });
  const begun = useRef(false);
  const layout = (key: keyof typeof box.current) => (e: { nativeEvent: { layout: LayoutRectangle } }) => {
    box.current[key] = e.nativeEvent.layout;
    const { root, content, top, slot, bottom } = box.current;
    if (!root || !content || !top || !slot || !bottom) return;
    const ox = content.x + top.x;
    const oy = content.y + top.y;
    geo.value = {
      W: root.width,
      H: root.height,
      home: { x: ox + slot.x + slot.width / 2, y: oy + slot.y + slot.height / 2, w: slot.width },
      tide: content.y + bottom.y - 34,
    };
    if (begun.current) return;
    begun.current = true;
    // Splash ditutup tepat saat frame pertama siap, lalu animasi mulai dari nol: tanpa jeda logo diam.
    SplashScreen.hideAsync()
      .catch(() => undefined)
      .finally(() => {
        started.value = true;
      });
  };

  const replay = () => {
    run.current++;
    forced.value = true;
    setState('idle');
    setShown(false);
    shownUI.value = false;
    level.value = 1.04;
    clock.value = T.start;
  };
  // Ketuk di mana saja selama babak gelap untuk melewati ke ombak.
  const skip = () => {
    clock.value = Math.max(clock.value, T.wave[0]);
  };

  const login = async () => {
    if (state === 'loading' || state === 'success') return;
    const mine = run.current;
    setState('loading');
    const result = await onLogin();
    if (mine !== run.current) return;
    setState(result);
    if (result !== 'success') {
      setTimeout(() => {
        if (mine === run.current) setState((s) => (s === result ? 'idle' : s));
      }, 4000);
    }
  };

  const locked = state === 'loading' || state === 'success';
  // CSS desain: width: min(44vw, 24dvh, 190px)
  const slotW = Math.min(190, win.width * 0.44, win.height * 0.24);

  return (
    <View style={styles.root} onLayout={layout('root')}>
      <StatusBar style={shown ? 'dark' : 'light'} />
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>

      <View
        style={[styles.content, { paddingTop: 24 + insets.top, paddingBottom: 16 + insets.bottom }]}
        onLayout={layout('content')}
        pointerEvents={shown ? 'box-none' : 'none'}
      >
        <View style={styles.top} onLayout={layout('top')}>
          <Pressable
            onLayout={layout('slot')}
            onPress={replay}
            accessibilityRole="button"
            accessibilityLabel="Putar ulang animasi logo"
            style={{ width: slotW, aspectRatio: 664 / 636 }}
          />
          <Rise time={time} i={0}>
            <Text style={styles.h1}>KeudeQu</Text>
          </Rise>
          <Rise time={time} i={1}>
            <Text style={styles.lead}>Catat penjualan, tahu untungnya.</Text>
          </Rise>
        </View>

        <View onLayout={layout('bottom')}>
          <Rise time={time} i={2}>
            <Pressable
              onPress={login}
              disabled={locked}
              accessibilityRole="button"
              accessibilityState={{ disabled: locked, busy: state === 'loading' }}
              style={({ pressed }) => [styles.go, locked ? styles.goLocked : pressed && styles.goPressed]}
            >
              <View style={styles.g}>
                <GoogleG />
              </View>
              <Text style={styles.goText}>Lanjutkan dengan Google</Text>
            </Pressable>
          </Rise>
          <Rise time={time} i={3}>
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {NOTES[state]}
            </Text>
          </Rise>
          <Rise time={time} i={4}>
            <Text style={styles.legal}>{buildLabel}</Text>
          </Rise>
        </View>
      </View>

      {!shown && <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityLabel="Lewati animasi" />}
    </View>
  );
}

/** Muncul berurutan setelah ombak (CSS desain: opacity .5s, naik 22px .8s, jeda 0,08s per baris). */
function Rise({ time, i, children }: { time: SharedValue<number>; i: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const t = time.value - T.ui - i * 0.08;
    return {
      opacity: clamp(t / 0.5),
      transform: [{ translateY: 22 * (1 - eRise(clamp(t / 0.8))) }],
    };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

const G_PATHS: readonly (readonly [string, string])[] = [
  ['#EA4335', 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'],
  ['#4285F4', 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'],
  ['#FBBC05', 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'],
  ['#34A853', 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'],
];

/** Logo "G" resmi Google (pedoman merek tombol Google Sign-In). */
function GoogleG() {
  return (
    <Canvas style={styles.gIcon}>
      <Group transform={[{ scale: 20 / 48 }]}>
        {G_PATHS.map(([color, d]) => (
          <Path key={color} path={d} color={color} />
        ))}
      </Group>
    </Canvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ink },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    paddingHorizontal: 24,
  },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  h1: {
    marginTop: 28,
    fontFamily: fonts[800],
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.4,
    color: C.ink,
    textAlign: 'center',
  },
  lead: {
    marginTop: 10,
    fontFamily: fonts[500],
    fontSize: 18,
    lineHeight: 26,
    color: C.ink,
    textAlign: 'center',
  },
  go: {
    height: 60,
    borderRadius: 30,
    backgroundColor: C.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  goPressed: { backgroundColor: '#262D34' },
  goLocked: { backgroundColor: C.leaf },
  g: {
    width: 36,
    height: 36,
    marginLeft: -12,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gIcon: { width: 20, height: 20 },
  goText: { fontFamily: fonts[700], fontSize: 17, color: '#FFFFFF' },
  note: {
    marginTop: 14,
    minHeight: 21,
    fontFamily: fonts[600],
    fontSize: 14,
    lineHeight: 21,
    color: '#0B3B28',
    textAlign: 'center',
  },
  legal: {
    marginTop: 6,
    fontFamily: fonts[500],
    fontSize: 12,
    lineHeight: 18,
    color: '#0B3B28',
    opacity: 0.8,
    textAlign: 'center',
  },
});
