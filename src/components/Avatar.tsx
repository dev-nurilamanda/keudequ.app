import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';

/** Foto profil Google, atau inisial bila tidak ada. */
export function Avatar({ name, photoURL, size = 56 }: { name?: string | null; photoURL?: string | null; size?: number }) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.wrap, box]}>
      {photoURL ? <Image source={{ uri: photoURL }} style={box} /> : <Text style={font(800, size * 0.42, colors.mint)}>{initial}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
