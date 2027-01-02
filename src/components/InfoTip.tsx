import { Ionicons } from '@expo/vector-icons';
import { createContext, useContext, useState, type ReactNode, type Ref } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { MenuHost, type MenuHandle } from './PopMenu';
import { Pressable } from './Pressable';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { colors, font, radius } from '../theme';

/**
 * Tanda ⓘ: penjelasan yang memang perlu (konsep uang, akibat sebuah pilihan) disembunyikan di sini,
 * bukan ditulis sebagai kalimat kecil di bawah setiap label. Ketuk → kartu kecil; ketuk di mana saja → tutup.
 *
 * Kartu digambar oleh `InfoHost` terdekat (di dalam lembar/layar yang sama), BUKAN Modal baru:
 * Modal kedua di Android merebut fokus jendela → keyboard tertutup, lembar turun-naik, layar berkedip
 * (video 42105).
 */
type Tip = { title: string; text: string };
const HostCtx = createContext<((t: Tip | null) => void) | null>(null);

/** Wadah kartu ⓘ dan pilihan dropdown: bungkus isi sebuah Modal/layar dengan ini (mengisi penuh induknya). */
export function InfoHost({ menu, children }: { /** Untuk tombol kembali HP di dalam Modal. */ menu?: Ref<MenuHandle>; children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);
  return (
    <HostCtx.Provider value={setTip}>
      <View style={styles.host}>
        <MenuHost handle={menu}>{children}</MenuHost>
        {tip ? (
          <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={[StyleSheet.absoluteFill, styles.backdrop]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setTip(null)} accessibilityLabel="Tutup info" />
            <TipCard tip={tip} />
          </Animated.View>
        ) : null}
      </View>
    </HostCtx.Provider>
  );
}

function TipCard({ tip }: { tip: Tip }) {
  return (
    <View style={styles.card} pointerEvents="none">
      <Text style={font(700, 15)}>{tip.title}</Text>
      <Text style={[font(500, 14, colors.muted), styles.text]}>{tip.text}</Text>
    </View>
  );
}

export function InfoTip({ title, text, color = colors.muted }: { title: string; text: string; color?: string }) {
  const host = useContext(HostCtx);
  const [open, setOpen] = useState(false); // hanya dipakai bila tidak ada InfoHost
  return (
    <>
      <Pressable
        onPress={() => (host ? host({ title, text }) : setOpen(true))}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Info: ${title}`}
        style={styles.icon}
      >
        <Ionicons name="information-circle-outline" size={17} color={color} />
      </Pressable>
      {host ? null : (
        <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
          <Pressable style={[styles.host, styles.backdrop]} onPress={() => setOpen(false)} accessibilityLabel="Tutup info">
            <TipCard tip={{ title, text }} />
          </Pressable>
        </Modal>
      )}
    </>
  );
}

/** Label dengan ⓘ opsional di sebelahnya. */
export function InfoLabel({ label, info, style, color }: { label: string; info?: string; style?: object; color?: string }) {
  return (
    <View style={styles.row}>
      <Text style={style ?? font(600, 15)}>{label}</Text>
      {info ? <InfoTip title={label} text={info} color={color} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  icon: { paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  // Kartu di bagian atas (bukan tengah) supaya tetap terlihat walau keyboard terbuka.
  backdrop: { backgroundColor: 'rgba(16,20,24,0.45)', justifyContent: 'flex-start', paddingTop: 120, paddingHorizontal: 32 },
  card: { backgroundColor: colors.card, borderRadius: radius.card - 6, padding: 20, gap: 6 },
  text: { lineHeight: 20 },
});
