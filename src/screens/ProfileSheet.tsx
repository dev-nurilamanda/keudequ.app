import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { renameBusiness, setOwnerProfile, type Business } from '../lib/business';

/**
 * Akun → Profil usaha: Nama usaha, Nama pemilik, Alamat sekaligus (permintaan Nuril 21 Des).
 * Disimpan → kartu Profil usaha di halaman Akun langsung terisi.
 */
export function ProfileSheet({
  visible,
  business,
  fallbackName,
  onClose,
}: {
  visible: boolean;
  business: Business;
  /** Nama akun Google, dipakai bila nama pemilik belum pernah diisi. */
  fallbackName: string;
  onClose: () => void;
}) {
  const [bizName, setBizName] = useState(business.name);
  const [owner, setOwner] = useState('');
  const [address, setAddress] = useState('');
  useEffect(() => {
    if (!visible) return;
    setBizName(business.name);
    setOwner(business.ownerProfile.name || fallbackName);
    setAddress(business.ownerProfile.address);
  }, [visible, business.name, business.ownerProfile, fallbackName]);

  const n = bizName.trim();
  const save = () => {
    if (!n) return Alert.alert('Periksa lagi', 'Nama usaha wajib diisi.');
    if (!owner.trim()) return Alert.alert('Periksa lagi', 'Nama pemilik wajib diisi.');
    const fail = (e: Error) => Alert.alert('Gagal menyimpan', e.message);
    if (n !== business.name) renameBusiness(business.id, n).catch(fail);
    setOwnerProfile(business.id, { name: owner, address }).catch(fail);
    onClose();
  };

  return (
    <Sheet visible={visible} title="Profil usaha" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} disabled={!n} />}>
      <View style={styles.body}>
        <TextField label="Nama usaha" value={bizName} onChangeText={setBizName} maxLength={60} placeholder="Mis. RILCELL" />
        <TextField label="Nama pemilik" value={owner} onChangeText={setOwner} maxLength={60} placeholder="Nama lengkap pemilik" />
        <TextField
          label="Alamat"
          value={address}
          onChangeText={setAddress}
          maxLength={200}
          multiline
          placeholder="Jalan, RT/RW, kecamatan, kabupaten"
          style={styles.area}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 16 },
  area: { height: 96, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
});
