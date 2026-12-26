import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import type { AvatarId } from '../lib/avatars';
import { colors, font } from '../theme';

// Ada di dalam aplikasi, jadi tetap muncul tanpa sinyal.
const ART: Record<AvatarId, ImageSourcePropType> = {
  poni: require('../../assets/avatars/poni.png'),
  headphone: require('../../assets/avatars/headphone.png'),
  topi: require('../../assets/avatars/topi.png'),
  kacamata: require('../../assets/avatars/kacamata.png'),
  hijab: require('../../assets/avatars/hijab.png'),
  kuncir: require('../../assets/avatars/kuncir.png'),
  kupluk: require('../../assets/avatars/kupluk.png'),
  ikal: require('../../assets/avatars/ikal.png'),
  kucing: require('../../assets/avatars/kucing.png'),
  robot: require('../../assets/avatars/robot.png'),
  toko: require('../../assets/avatars/toko.png'),
};

type Props = { name?: string | null; photoURL?: string | null; avatar?: AvatarId | ''; size?: number };

/** Avatar pilihan, atau foto profil Google, atau inisial bila tidak ada. */
export function Avatar({ name, photoURL, avatar, size = 56 }: Props) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  const box = { width: size, height: size, borderRadius: size / 2 };
  const source = avatar ? ART[avatar] : photoURL ? { uri: photoURL } : null;
  return (
    <View style={[styles.wrap, box]}>
      {source ? <Image source={source} style={box} /> : <Text style={font(800, size * 0.42, colors.mint)}>{initial}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
