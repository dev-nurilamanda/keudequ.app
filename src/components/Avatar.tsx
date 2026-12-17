import { Image, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius } from '../theme';

/** Foto profil Google, atau inisial bila tidak ada. */
export function Avatar({ name, photoURL, onPress }: { name?: string | null; photoURL?: string | null; onPress: () => void }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Akun" hitSlop={6} style={styles.wrap}>
      {photoURL ? <Image source={{ uri: photoURL }} style={styles.img} /> : <Text style={styles.initial}>{initial}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  img: { width: 40, height: 40 },
  initial: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
