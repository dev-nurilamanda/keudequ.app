import type { User } from '@react-native-firebase/auth';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../components/Avatar';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SyncBadge } from '../components/SyncBadge';
import { TextField } from '../components/TextField';
import {
  MAX_PAYMENT_ACCOUNTS,
  newAccountId,
  renameBusiness,
  setPaymentAccounts,
  type Business,
} from '../lib/business';
import { signOut } from '../lib/firebase';
import type { SyncStatus } from '../lib/sync';
import { colors, font, type } from '../theme';

const SUGGESTED = ['BSI', 'BRI', 'BCA', 'Mandiri', 'BNI', 'DANA', 'GoPay', 'ShopeePay', 'OVO'];

type Props = { user: User; business: Business; buildLabel: string; sync: SyncStatus };

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

export function AccountScreen({ user, business, buildLabel, sync }: Props) {
  const [name, setName] = useState(business.name);
  const [newAccount, setNewAccount] = useState('');
  useEffect(() => setName(business.name), [business.name]);

  const accounts = business.paymentAccounts;
  const has = (n: string) => accounts.some((a) => a.name.toLowerCase() === n.trim().toLowerCase());

  const saveName = () => {
    const n = name.trim();
    if (!n || n === business.name) return;
    renameBusiness(business.id, n).catch(warn('Gagal mengubah nama'));
  };

  const addAccount = (raw: string) => {
    const n = raw.trim();
    if (!n) return;
    if (has(n)) return Alert.alert('Sudah ada', `Akun "${n}" sudah ada di daftar.`);
    if (accounts.length >= MAX_PAYMENT_ACCOUNTS) return Alert.alert('Terlalu banyak', `Maksimal ${MAX_PAYMENT_ACCOUNTS} akun.`);
    setPaymentAccounts(business.id, [...accounts, { id: newAccountId(), name: n }]).catch(warn('Gagal menambah akun'));
    setNewAccount('');
  };

  const removeAccount = (id: string, n: string) =>
    Alert.alert(`Hapus akun "${n}"?`, 'Penjualan lama yang dibayar lewat akun ini tetap tercatat.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () =>
          setPaymentAccounts(business.id, accounts.filter((a) => a.id !== id)).catch(warn('Gagal menghapus akun')),
      },
    ]);

  const pending = sync.state === 'pending' ? sync.count : 0;
  const confirmSignOut = () => {
    // Data yang belum terkirim tetap aman di HP, tapi pengguna perlu tahu.
    const extra = pending
      ? `\n\nAda ${pending} data yang belum terkirim. Data itu akan terkirim saat kamu login lagi dengan akun yang sama di HP ini.`
      : '';
    Alert.alert('Keluar dari KeudeQu?', `Kamu bisa masuk lagi kapan saja dengan akun Google.${extra}`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <Screen title="Akun" aside={<SyncBadge status={sync} />}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.profile}>
          <Avatar name={user.displayName} photoURL={user.photoURL} />
          <View style={styles.flex}>
            <Text style={font(700, 17)} numberOfLines={1}>{user.displayName ?? 'Tanpa nama'}</Text>
            <Text style={type.caption} numberOfLines={1}>{user.email}</Text>
          </View>
        </Card>

        <Text style={[type.section, styles.sectionTitle]}>Usaha</Text>
        <TextField label="Nama usaha" value={name} onChangeText={setName} maxLength={60} onSubmitEditing={saveName} />
        {name.trim() && name.trim() !== business.name ? (
          <PillButton title="Simpan nama usaha" variant="dark" onPress={saveName} />
        ) : null}

        <Text style={[type.section, styles.sectionTitle]}>Akun pembayaran</Text>
        <Text style={[type.caption, styles.indent]}>
          Tempat uang masuk selain tunai: rekening bank atau e-wallet. Muncul sebagai pilihan cara bayar.
        </Text>
        {accounts.length ? (
          <Card>
            {accounts.map((a, i) => (
              <View key={a.id}>
                {i ? <Divider /> : null}
                <View style={styles.row}>
                  <Text style={[font(600, 16), styles.flex]}>{a.name}</Text>
                  <Pressable
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus akun ${a.name}`}
                    onPress={() => removeAccount(a.id, a.name)}
                  >
                    <Ionicons name="trash-outline" size={20} color={colors.loss} />
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        ) : null}
        <View style={styles.suggest}>
          {SUGGESTED.filter((s) => !has(s)).map((s) => (
            <Chip key={s} label={`+ ${s}`} selected={false} onPress={() => addAccount(s)} />
          ))}
        </View>
        <View style={styles.addRow}>
          <View style={styles.flex}>
            <TextField
              label="Akun lain"
              placeholder="mis. BRI a.n. Nuril"
              value={newAccount}
              onChangeText={setNewAccount}
              maxLength={40}
              onSubmitEditing={() => addAccount(newAccount)}
              returnKeyType="done"
            />
          </View>
          <PillButton title="Tambah" variant="dark" disabled={!newAccount.trim()} onPress={() => addAccount(newAccount)} style={styles.addBtn} />
        </View>

        <View style={{ height: 16 }} />
        <PillButton title="Keluar" variant="danger" onPress={confirmSignOut} />
        <Text style={[type.tiny, styles.center]}>{buildLabel}</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  flex: { flex: 1 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 14 },
  indent: { marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52 },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  addBtn: { height: 48 },
  center: { textAlign: 'center' },
});
