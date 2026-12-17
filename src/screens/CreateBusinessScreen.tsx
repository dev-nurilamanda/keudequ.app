import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { PillButton } from '../components/PillButton';
import { TextField } from '../components/TextField';
import { createBusiness } from '../lib/business';
import { colors, spacing, typography } from '../theme';

export function CreateBusinessScreen({ uid }: { uid: string }) {
  const [name, setName] = useState('');

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return Alert.alert('Nama usaha wajib diisi');
    createBusiness(uid, trimmed).catch((e: Error) => Alert.alert('Gagal menyimpan usaha', e.message));
  };

  return (
    <GlassCard style={styles.card}>
      <Text style={styles.title}>Buat usaha pertamamu</Text>
      <Text style={styles.body}>Beri nama usahamu. Nama ini bisa diubah nanti.</Text>
      <TextField
        label="Nama usaha"
        placeholder="mis. Keude Kopi Nuril"
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={{ height: spacing.sm }} />
      <PillButton title="Buat usaha" onPress={submit} disabled={!name.trim()} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  title: { ...typography.title, color: colors.label },
  body: { ...typography.body, color: colors.secondaryLabel },
});
