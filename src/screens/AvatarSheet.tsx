import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Avatar } from '../components/Avatar';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { AVATARS, type AvatarId } from '../lib/avatars';
import { setOwnerAvatar } from '../lib/business';
import { colors, pressedScale } from '../theme';

type Props = { bizId: string; current: AvatarId | ''; name: string; photoURL?: string | null; onClose: () => void };

/** Akun → ketuk foto: pilih avatar bawaan, atau kembali ke foto Google (pilihan pertama). */
export function AvatarSheet({ visible, ...props }: Props & { visible: boolean }) {
  return (
    <SheetModal visible={visible} onClose={props.onClose}>
      <Picker {...props} />
    </SheetModal>
  );
}

/** Dipasang ulang tiap lembar dibuka, jadi selalu mulai dari avatar yang sedang dipakai. */
function Picker({ bizId, current, name, photoURL, onClose }: Props) {
  const [pick, setPick] = useState(current);
  const save = () => {
    if (pick !== current) setOwnerAvatar(bizId, pick).catch((e: Error) => Alert.alert('Gagal menyimpan avatar', e.message));
    onClose();
  };
  return (
    <SheetPanel
      title="Pilih avatar"
      onClose={onClose}
      footer={<PillButton title={pick ? 'Pakai avatar ini' : photoURL ? 'Pakai foto Google' : 'Pakai inisial'} onPress={save} />}
    >
      <View style={styles.preview}>
        <Avatar name={name} photoURL={photoURL} avatar={pick} size={104} />
      </View>
      <Card style={styles.grid}>
        {(['', ...AVATARS] as const).map((a) => (
          <View key={a} style={styles.cell}>
            <Pressable
              onPress={() => setPick(a)}
              accessibilityRole="radio"
              accessibilityState={{ selected: a === pick }}
              accessibilityLabel={a ? `Avatar ${a}` : photoURL ? 'Foto Google' : 'Inisial nama'}
              style={({ pressed }) => [styles.ring, a === pick && styles.on, pressed && pressedScale]}
            >
              <Avatar name={name} photoURL={photoURL} avatar={a} size={60} />
            </Pressable>
          </View>
        ))}
      </Card>
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingVertical: 12, rowGap: 8 },
  cell: { width: '25%', alignItems: 'center' },
  ring: { padding: 3, borderRadius: 36, borderWidth: 3, borderColor: 'transparent' },
  on: { borderColor: colors.profit },
});
