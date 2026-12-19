import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius } from '../theme';

/**
 * Tanda ⓘ: penjelasan yang memang perlu (konsep uang, akibat sebuah pilihan) disembunyikan di sini,
 * bukan ditulis sebagai kalimat kecil di bawah setiap label. Ketuk → kartu kecil; ketuk di mana saja → tutup.
 */
export function InfoTip({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Info: ${title}`}
        style={styles.icon}
      >
        <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Tutup info">
          <View style={styles.card}>
            <Text style={font(700, 15)}>{title}</Text>
            <Text style={[font(500, 14, colors.muted), styles.text]}>{text}</Text>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** Label dengan ⓘ opsional di sebelahnya. */
export function InfoLabel({ label, info, style }: { label: string; info?: string; style?: object }) {
  return (
    <View style={styles.row}>
      <Text style={style ?? font(600, 15)}>{label}</Text>
      {info ? <InfoTip title={label} text={info} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(16,20,24,0.45)', justifyContent: 'center', padding: 32 },
  card: { backgroundColor: colors.card, borderRadius: radius.card - 6, padding: 20, gap: 6 },
  text: { lineHeight: 20 },
});
