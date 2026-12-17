import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { Card } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { TextField } from '../components/TextField';
import { createBusiness } from '../lib/business';
import { font, type } from '../theme';

export function CreateBusinessScreen({ uid }: { uid: string }) {
  const [name, setName] = useState('');

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return Alert.alert('Nama usaha wajib diisi');
    createBusiness(uid, trimmed).catch((e: Error) => Alert.alert('Gagal menyimpan usaha', e.message));
  };

  return (
    <Card style={styles.card}>
      <Text style={font(800, 21)}>Buat usaha pertamamu</Text>
      <Text style={type.caption}>Beri nama usahamu. Nama ini bisa diubah nanti di Pengaturan.</Text>
      <TextField
        label="Nama usaha"
        tone="field"
        placeholder="mis. RILCELL"
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <PillButton title="Buat usaha" onPress={submit} disabled={!name.trim()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 14 },
});
