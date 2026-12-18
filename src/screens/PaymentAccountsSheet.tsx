import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Divider } from '../components/Card';
import { Chip } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { MAX_PAYMENT_ACCOUNTS, newAccountId, setPaymentAccounts, type Business } from '../lib/business';
import { colors, font, type } from '../theme';

const SUGGESTED = ['BSI', 'BRI', 'BCA', 'Mandiri', 'BNI', 'DANA', 'GoPay', 'ShopeePay', 'OVO'];

const warn = (title: string) => (e: Error) => Alert.alert(title, e.message);

/** Pengaturan → Akun pembayaran: daftar akun + tambah cepat + akun lain. */
export function PaymentAccountsSheet({ visible, business, onClose }: { visible: boolean; business: Business; onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const accounts = business.paymentAccounts;
  const has = (n: string) => accounts.some((a) => a.name.toLowerCase() === n.trim().toLowerCase());
  const suggestions = SUGGESTED.filter((s) => !has(s));

  const add = (raw: string) => {
    const n = raw.trim();
    if (!n) return;
    if (has(n)) return Alert.alert('Sudah ada', `Akun "${n}" sudah ada di daftar.`);
    if (accounts.length >= MAX_PAYMENT_ACCOUNTS) return Alert.alert('Terlalu banyak', `Maksimal ${MAX_PAYMENT_ACCOUNTS} akun.`);
    setPaymentAccounts(business.id, [...accounts, { id: newAccountId(), name: n }]).catch(warn('Gagal menambah akun'));
    setDraft('');
  };

  const remove = (id: string, n: string) =>
    Alert.alert(`Hapus akun "${n}"?`, 'Penjualan lama yang dibayar lewat akun ini tetap tercatat.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => setPaymentAccounts(business.id, accounts.filter((a) => a.id !== id)).catch(warn('Gagal menghapus akun')),
      },
    ]);

  return (
    <Sheet visible={visible} title="Akun pembayaran" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.caption, styles.indent]}>
          Rekening bank atau e-wallet tempat uang masuk selain tunai. Muncul sebagai pilihan cara bayar saat menyimpan
          penjualan.
        </Text>

        <Text style={[type.section, styles.indent]}>Akunmu</Text>
        {accounts.length ? (
          <Card>
            {accounts.map((a, i) => (
              <View key={a.id}>
                {i ? <Divider /> : null}
                <View style={styles.row}>
                  <Text style={[font(600, 15), styles.flex]}>{a.name}</Text>
                  <Pressable
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus akun ${a.name}`}
                    onPress={() => remove(a.id, a.name)}
                  >
                    <Ionicons name="trash-outline" size={20} color={colors.loss} />
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <Card style={styles.empty}>
            <Text style={type.caption}>Belum ada. Saat ini cara bayar hanya Tunai dan Utang.</Text>
          </Card>
        )}

        {suggestions.length ? (
          <>
            <Text style={[type.section, styles.indent]}>Tambah cepat</Text>
            <View style={styles.chips}>
              {suggestions.map((s) => (
                <Chip key={s} label={`+ ${s}`} selected={false} onPress={() => add(s)} />
              ))}
            </View>
          </>
        ) : null}

        <Text style={[type.section, styles.indent]}>Akun lain</Text>
        <TextField
          label="Nama akun"
          placeholder="mis. Bank Aceh, LinkAja, BRI a.n. Nuril"
          value={draft}
          onChangeText={setDraft}
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={() => add(draft)}
        />
        <PillButton title="Tambah akun" variant="dark" disabled={!draft.trim()} onPress={() => add(draft)} />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  indent: { marginHorizontal: 16, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 54 },
  flex: { flex: 1 },
  empty: { padding: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
