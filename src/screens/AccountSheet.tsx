import type { User } from '@react-native-firebase/auth';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GlassCard } from '../components/GlassCard';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { renameBusiness, type Business } from '../lib/business';
import { signOut } from '../lib/firebase';
import { colors, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  user: User;
  business: Business;
  buildLabel: string;
  pendingCount: number;
  onClose: () => void;
};

export function AccountSheet({ visible, user, business, buildLabel, pendingCount, onClose }: Props) {
  const [name, setName] = useState(business.name);
  useEffect(() => {
    if (visible) setName(business.name);
  }, [visible, business.name]);

  const saveName = () => {
    const n = name.trim();
    if (!n || n === business.name) return;
    renameBusiness(business.id, n).catch((e: Error) => Alert.alert('Gagal mengubah nama', e.message));
  };

  const confirmSignOut = () => {
    // Data yang belum terkirim tetap aman di HP, tapi pengguna perlu tahu.
    const warn = pendingCount
      ? `\n\nAda ${pendingCount} data yang belum terkirim. Data itu akan terkirim saat kamu login lagi dengan akun yang sama di HP ini.`
      : '';
    Alert.alert('Keluar dari KeudeQu?', `Kamu bisa masuk lagi kapan saja dengan akun Google.${warn}`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: () => {
          onClose();
          signOut();
        },
      },
    ]);
  };

  return (
    <Sheet visible={visible} title="Akun" closeLabel="Tutup" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <GlassCard style={{ gap: 2 }}>
          <Text style={styles.name}>{user.displayName ?? 'Tanpa nama'}</Text>
          <Text style={styles.muted}>{user.email}</Text>
        </GlassCard>

        <View style={{ gap: spacing.sm }}>
          <TextField label="Nama usaha" value={name} onChangeText={setName} maxLength={60} onSubmitEditing={saveName} />
          <PillButton
            title="Simpan nama usaha"
            variant="secondary"
            onPress={saveName}
            disabled={!name.trim() || name.trim() === business.name}
          />
        </View>

        <PillButton title="Keluar" variant="danger" onPress={confirmSignOut} />
        <Text style={styles.build}>{buildLabel}</Text>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.lg },
  name: { ...typography.title, color: colors.label },
  muted: { ...typography.body, color: colors.secondaryLabel },
  build: { ...typography.caption, color: colors.secondaryLabel, textAlign: 'center' },
});
