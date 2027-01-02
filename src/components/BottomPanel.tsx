import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { colors, radius, type } from '../theme';
import { Pressable } from './Pressable';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Diam di antara judul dan isi (kolom cari). */
  top?: ReactNode;
  /** Tombol tetap di bawah, tidak ikut tergulir. */
  footer?: ReactNode;
  /** Tinggi tetap: isinya menyusut saat dicari, lembarnya tidak ikut naik turun. */
  tall?: boolean;
  /** Untuk menggulir isi dari luar. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

/**
 * Lembar putih dari bawah (model B, pilihan Nuril 2 Jan): layar di belakangnya tidak bergeser.
 * Digambar di dalam layar yang sama, bukan Modal kedua (rawan tidak muncul di Android).
 */
export function BottomPanel({ title, onClose, children, top, footer, tall, scrollRef }: Props) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const y = useRef(new Animated.Value(400)).current;
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  }, [y]);
  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={`Tutup ${title}`} />
      <Animated.View accessibilityViewIsModal style={[styles.panel, tall && styles.tall, { paddingBottom: kb ? 10 : insets.bottom + 16, transform: [{ translateY: y }] }]}>
        <Text style={[type.sheetTitle, styles.title]} accessibilityRole="header">{title}</Text>
        {top}
        <ScrollView ref={scrollRef} style={tall ? styles.fill : styles.list} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {footer}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  panel: { maxHeight: '80%', backgroundColor: colors.card, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 20 },
  tall: { height: '80%' },
  title: { paddingHorizontal: 20, paddingBottom: 10 },
  list: { flexGrow: 0, flexShrink: 1 },
  fill: { flex: 1 },
});
