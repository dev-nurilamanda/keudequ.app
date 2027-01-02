import { useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, StyleSheet, Text, View } from 'react-native';
import { InfoHost } from './InfoTip';
import type { MenuHandle } from './PopMenu';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, type } from '../theme';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { RoundButton } from './RoundButton';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Area tetap di bawah (mis. tombol simpan), di atas inset navigasi. */
  footer?: ReactNode;
  /** Lapisan di atas seluruh lembar (mis. lembar pilih), ikut naik bersama keyboard. */
  overlay?: ReactNode;
};

/**
 * Lembar layar penuh (form produk). Modal Android tidak mewarisi inset dari root,
 * jadi punya SafeAreaProvider sendiri + status bar tembus pandang.
 */
export function Sheet(props: Props) {
  const menu = useRef<MenuHandle>(null);
  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (!menu.current?.close()) props.onClose();
      }}
    >
      <SafeAreaProvider>
        <InfoHost menu={menu}>
          <PageBody {...props} />
        </InfoHost>
      </SafeAreaProvider>
    </Modal>
  );
}

/** Isi halaman penuh: ‹ judul, isi, tombol tetap di bawah. Dipakai di dalam Modal (Sheet) atau langsung di layar (Pembayaran). */
export function PageBody({ title, onClose, children, footer, overlay }: Omit<Props, 'visible'>) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  // Keyboard terbuka: keyboard sudah menutupi area navigasi, jadi inset bawah tidak dipakai (tanpa celah).
  const bottom = kb ? 10 : insets.bottom + 16;
  return (
    <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top }]} behavior="padding">
      <View style={styles.header}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onClose} />
        <Text style={[type.navTitle, styles.title]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        <View style={styles.side} />
      </View>
      <View style={styles.body}>{children}</View>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View>
      ) : (
        <View style={{ height: kb ? 0 : insets.bottom }} />
      )}
      {overlay}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  title: { flex: 1, textAlign: 'center' },
  side: { width: 44 },
  body: { flex: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 10, gap: 10, backgroundColor: colors.background },
});
