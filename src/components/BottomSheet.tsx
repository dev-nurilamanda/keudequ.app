import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, type } from '../theme';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { InfoHost } from './InfoTip';
import type { MenuHandle } from './PopMenu';
import { RoundButton } from './RoundButton';

/**
 * Wadah lembar bawah (desain: sudut atas 36, latar #F1F3F4, layar belakang digelapkan).
 * Satu Modal bisa berganti isi (mis. Isi produk → Pembayaran) tanpa menutup-membuka
 * dua Modal berurutan — di Android itu sering membuat Modal kedua tidak muncul.
 */
export function SheetModal({ visible, onClose, onBack, children }: { visible: boolean; onClose: () => void; /** Tombol kembali HP: mundur satu langkah, bukan menutup. */ onBack?: () => void; children: ReactNode }) {
  const menu = useRef<MenuHandle>(null);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (!menu.current?.close()) (onBack ?? onClose)();
      }}
    >
      <SafeAreaProvider>
        <InfoHost menu={menu}>
          <Container onClose={onClose}>{children}</Container>
        </InfoHost>
      </SafeAreaProvider>
    </Modal>
  );
}

function Container({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const y = useRef(new Animated.Value(400)).current;
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [y]);

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup" />
      <Animated.View
        style={[styles.panel, { paddingBottom: kb ? 10 : insets.bottom + 16, marginTop: insets.top + 24, transform: [{ translateY: y }] }]}
      >
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

type PanelProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Ada = tombol ‹ di kiri judul. */
  onBack?: () => void;
  children: ReactNode;
  /** Tombol tetap di bawah, tidak ikut tergulir. */
  footer?: ReactNode;
  /** Untuk menggulir isi dari luar. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

/** Isi lembar: judul + ✕, isi yang bisa digulir, tombol di bawah. */
export function SheetPanel({ title, subtitle, onClose, onBack, children, footer, scrollRef }: PanelProps) {
  return (
    <>
      <View style={styles.header}>
        {onBack ? <RoundButton name="chevron-back" label="Kembali" onPress={onBack} /> : null}
        <View style={styles.flex}>
          <Text style={type.sheetTitle} numberOfLines={2} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={[type.small, { color: colors.muted }]}>{subtitle}</Text> : null}
        </View>
        <RoundButton name="close" label="Tutup" onPress={onClose} />
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.shrink}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );
}

/** Lembar bawah sederhana dengan satu isi. */
export function BottomSheet({ visible, ...panel }: PanelProps & { visible: boolean }) {
  return (
    <SheetModal visible={visible} onClose={panel.onClose}>
      <SheetPanel {...panel} />
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  panel: {
    flexShrink: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: 20,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  flex: { flex: 1, gap: 2 },
  shrink: { flexShrink: 1 },
  content: { paddingHorizontal: 16, gap: 12, paddingBottom: 4 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
});
