import { Ionicons } from '@expo/vector-icons';
import type { User } from '@react-native-firebase/auth';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SettingsRow } from '../components/SettingsRow';
import { SyncBadge } from '../components/SyncBadge';
import { setOwnerProfile, type Business } from '../lib/business';
import { expenseSummary, expenseTypes } from '../lib/expenses';
import { signOut } from '../lib/firebase';
import { formatNumber, formatRupiah } from '../lib/format';
import { accountTitle } from '../lib/profile';
import { RESET_OPTIONS, resetPlan, resetSummary, type ResetMode } from '../lib/reset';
import { fetchResetData, runReset } from '../lib/resetStore';
import { dayKey } from '../lib/sales';
import type { SyncStatus } from '../lib/sync';
import { useExpenseJournal } from '../lib/walletStore';
import type { Wallet } from '../lib/wallets';
import { colors, font, type } from '../theme';
import { BusinessNameSheet } from './BusinessNameSheet';
import { DiscountSheet } from './DiscountSheet';
import { ExpensePage, monthShort } from './ExpenseScreens';
import { ExportSheet } from './ExportSheet';
import { TariffSheet } from './TariffSheet';

type Props = { user: User; business: Business; buildLabel: string; sync: SyncStatus; wallets: Wallet[] };

const SYNC_TEXT: Record<SyncStatus['state'], string> = {
  synced: 'Semua tersimpan di server',
  pending: 'Ada data belum terkirim',
  offline: 'Offline — tersimpan di HP',
};

/**
 * Tab "Lainnya" (dulu Pengaturan): akun paling atas (judul bagian = nama pemilik), lalu Catatan usaha
 * (Pengeluaran), Pengaturan, Data. Akun & Pengeluaran dibuka sebagai halaman sendiri.
 */
export function SettingsScreen({ user, business, buildLabel, sync, wallets }: Props) {
  const [open, setOpen] = useState<'export' | 'tariff' | 'discount' | null>(null);
  const [page, setPage] = useState<'account' | 'expenses' | 'data' | null>(null);
  const isOwner = business.members[user.uid] === 'owner';
  const t = business.adminTariff;
  const pending = sync.state === 'pending' ? sync.count : 0;
  const { journals, error } = useExpenseJournal(business.id, true);
  const month = dayKey().slice(0, 7);
  const spent = journals ? expenseSummary(journals, month, expenseTypes(business.expenseTypes)).total : null;
  const title = isOwner ? accountTitle(business.ownerProfile, user.displayName) : (user.displayName ?? 'Akun');

  // Tombol kembali HP: tutup halaman Akun / Pengeluaran dulu, bukan keluar aplikasi.
  useEffect(() => {
    if (!page) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(null);
      return true;
    });
    return () => sub.remove();
  }, [page]);

  const confirmSignOut = () => {
    // Data yang belum terkirim tetap aman di HP, tapi pengguna perlu tahu.
    const extra = pending ? `${pending} data belum terkirim. Terkirim saat kamu masuk lagi di HP ini.` : undefined;
    Alert.alert('Keluar dari KeudeQu?', extra, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  if (page === 'account') {
    return <AccountPage user={user} business={business} isOwner={isOwner} title={title} onSignOut={confirmSignOut} onBack={() => setPage(null)} />;
  }
  if (page === 'data') {
    return <DataPage business={business} isOwner={isOwner} sync={sync} onBack={() => setPage(null)} />;
  }
  if (page === 'expenses') {
    return (
      <ExpensePage
        business={business}
        uid={user.uid}
        isOwner={isOwner}
        journals={journals}
        error={error}
        wallets={wallets}
        onBack={() => setPage(null)}
      />
    );
  }

  return (
    <Screen title="Lainnya">
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[type.section, styles.sectionTitle]} numberOfLines={1}>{title}</Text>
        <Card>
          <Pressable
            onPress={() => setPage('account')}
            accessibilityRole="button"
            accessibilityLabel={`Akun ${title}`}
            style={({ pressed }) => [styles.profile, pressed && { backgroundColor: colors.field }]}
          >
            <Avatar name={title} photoURL={user.photoURL} size={48} />
            <View style={styles.flex}>
              <Text style={font(700, 16)} numberOfLines={1}>{title}</Text>
              <Text style={type.caption} numberOfLines={1}>Akun Google · {user.email}</Text>
            </View>
            <Text style={[font(600, 12, colors.profit), styles.badge]}>{isOwner ? 'Pemilik' : 'Kasir'}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </Card>

        <Text style={[type.section, styles.sectionTitle]}>Catatan usaha</Text>
        <Card>
          <SettingsRow
            icon="receipt-outline"
            title="Pengeluaran"
            value={spent === null ? '' : `${monthShort(month).split(' ')[0]} · ${spent ? formatRupiah(spent) : 'Rp0'}`}
            onPress={() => setPage('expenses')}
          />
        </Card>

        {isOwner ? (
          <>
            <Text style={[type.section, styles.sectionTitle]}>Pengaturan</Text>
            <Card>
              <SettingsRow
                icon="swap-vertical-outline"
                title="Tarif admin transfer"
                value={`${formatNumber(t.mid)} · ${formatNumber(t.high)}`}
                onPress={() => setOpen('tariff')}
              />
              <Divider />
              <SettingsRow
                icon="pricetag-outline"
                title="Diskon"
                value={business.discounts.length ? `${business.discounts.length} pilihan` : 'Belum ada'}
                onPress={() => setOpen('discount')}
              />
            </Card>
          </>
        ) : null}

        <Text style={[type.section, styles.sectionTitle]}>Data</Text>
        <Card>
          <SettingsRow
            icon="cloud-outline"
            title={SYNC_TEXT[sync.state]}
            right={<SyncBadge status={sync} compact />}
            onPress={() => setPage('data')}
          />
          <Divider />
          <SettingsRow icon="download-outline" title="Ekspor data" value="CSV" onPress={() => setOpen('export')} />
        </Card>

        <Text style={[type.tiny, styles.center]}>{buildLabel}</Text>
      </ScrollView>

      <ExportSheet visible={open === 'export'} business={business} onClose={() => setOpen(null)} />
      <TariffSheet visible={open === 'tariff'} business={business} onClose={() => setOpen(null)} />
      <DiscountSheet visible={open === 'discount'} business={business} onClose={() => setOpen(null)} />
    </Screen>
  );
}

/** Halaman Akun: foto & akun Google, Nama usaha, Nama pemilik + Alamat (pemilik), Simpan, Keluar. */
function AccountPage({
  user,
  business,
  isOwner,
  title,
  onSignOut,
  onBack,
}: {
  user: User;
  business: Business;
  isOwner: boolean;
  title: string;
  onSignOut: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(business.ownerProfile.name || user.displayName || '');
  const [address, setAddress] = useState(business.ownerProfile.address);
  const [saved, setSaved] = useState('');
  const [renaming, setRenaming] = useState(false);

  const save = () => {
    if (!name.trim()) return Alert.alert('Periksa lagi', 'Nama pemilik wajib diisi.');
    setOwnerProfile(business.id, { name, address }).catch((e: Error) => Alert.alert('Gagal menyimpan', e.message));
    setSaved('Tersimpan');
    setTimeout(() => setSaved(''), 2000);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.headTitle]} accessibilityRole="header">Akun</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.big}>
          <Avatar name={title} photoURL={user.photoURL} size={72} />
          <Text style={font(800, 19)} numberOfLines={1}>{title}</Text>
          <Text style={type.caption} numberOfLines={1}>Akun Google · {user.email}</Text>
        </View>
        <Card>
          <SettingsRow
            icon="storefront-outline"
            title="Nama usaha"
            value={business.name}
            onPress={isOwner ? () => setRenaming(true) : undefined}
          />
        </Card>
        {isOwner ? (
          <>
            <Card style={styles.form}>
              <Text style={font(600, 13, colors.muted)}>Nama pemilik</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Nama lengkap pemilik"
                placeholderTextColor={colors.muted}
                maxLength={60}
                style={[font(500, 15), styles.input]}
              />
              <Text style={[font(600, 13, colors.muted), styles.gap]}>Alamat</Text>
              <TextInput
                value={address}
                onChangeText={setAddress}
                placeholder="Jalan, RT/RW, kecamatan, kabupaten"
                placeholderTextColor={colors.muted}
                maxLength={200}
                multiline
                style={[font(500, 15), styles.input, styles.area]}
              />
            </Card>
            {saved ? <Text style={[font(600, 13, colors.profit), styles.center]}>{saved}</Text> : null}
            <PillButton title="Simpan" onPress={save} />
          </>
        ) : (
          <Text style={[type.caption, styles.center]}>Nama & alamat pemilik diisi oleh pemilik usaha.</Text>
        )}
        <View style={{ height: 6 }} />
        <PillButton title="Keluar" variant="danger" onPress={onSignOut} />
      </ScrollView>
      <BusinessNameSheet visible={renaming} business={business} onClose={() => setRenaming(false)} />
    </View>
  );
}

/**
 * "Semua tersimpan di server": status sinkron + Hapus data percobaan (pemilik).
 * Data dihitung langsung dari server, lalu satu konfirmasi sebelum dihapus.
 */
function DataPage({ business, isOwner, sync, onBack }: { business: Business; isOwner: boolean; sync: SyncStatus; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<ResetMode>('trx');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  const pending = sync.state === 'pending' ? sync.count : 0;

  const start = async () => {
    if (busy) return;
    setDone('');
    setBusy('Menghitung data di server…');
    try {
      const data = await fetchResetData(business.id);
      setBusy('');
      const opt = RESET_OPTIONS.find((o) => o.mode === mode)!;
      Alert.alert(`Hapus: ${opt.title}?`, `${resetSummary(mode, data)}.\n\nTidak bisa dibatalkan.`, [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setBusy('Menghapus…');
            try {
              await runReset(business.id, resetPlan(mode, data));
              setDone('Data percobaan sudah dihapus.');
            } catch (e) {
              Alert.alert('Gagal menghapus', (e as Error).message);
            } finally {
              setBusy('');
            }
          },
        },
      ]);
    } catch (e) {
      setBusy('');
      Alert.alert('Gagal mengambil data', `Pastikan HP tersambung internet.\n\n${(e as Error).message}`);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.headTitle]} accessibilityRole="header">Data di server</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.status}>
          <SyncBadge status={sync} compact />
          <View style={styles.flex}>
            <Text style={font(700, 15)}>{SYNC_TEXT[sync.state]}</Text>
            <Text style={type.caption}>{pending ? `${pending} data menunggu terkirim` : 'Data di HP ini sama dengan di server.'}</Text>
          </View>
        </Card>

        {isOwner ? (
          <>
            <Text style={[type.section, styles.sectionTitle]}>Hapus data</Text>
            {RESET_OPTIONS.map((o) => {
              const on = o.mode === mode;
              return (
                <Pressable
                  key={o.mode}
                  onPress={() => setMode(o.mode)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.option, on && styles.optionOn]}
                >
                  <View style={[styles.radio, on && styles.radioOn]} />
                  <View style={[styles.flex, { gap: 3 }]}>
                    <Text style={font(700, 15)}>{o.title}</Text>
                    <Text style={font(500, 12.5, colors.loss)}>Dihapus: {o.deleted}</Text>
                    <Text style={font(500, 12.5, colors.profit)}>Tetap: {o.kept}</Text>
                  </View>
                </Pressable>
              );
            })}
            {pending ? (
              <Text style={[font(600, 13, colors.loss), styles.center]}>
                Tunggu {pending} data terkirim dulu — kalau tidak, data itu muncul lagi setelah dihapus.
              </Text>
            ) : null}
            {busy ? <Text style={[font(600, 13, colors.muted), styles.center]}>{busy}</Text> : null}
            {done ? <Text style={[font(600, 13, colors.profit), styles.center]}>{done}</Text> : null}
            <PillButton title="Hapus data" variant="danger" onPress={start} disabled={!!busy || !!pending} />
            <Text style={[type.caption, styles.center]}>Hanya pemilik. Butuh internet. Ekspor CSV dulu bila masih ingin menyimpan datanya.</Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  headTitle: { flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  badge: { backgroundColor: '#E6F4EC', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, overflow: 'hidden' },
  flex: { flex: 1 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12 },
  center: { textAlign: 'center' },
  big: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  form: { padding: 16, gap: 6 },
  gap: { marginTop: 10 },
  input: { minHeight: 48, borderRadius: 16, backgroundColor: colors.field, paddingHorizontal: 14, paddingVertical: 12 },
  area: { minHeight: 84, textAlignVertical: 'top' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  option: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.card },
  optionOn: { borderColor: colors.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#B8BEC3', marginTop: 1 },
  radioOn: { borderWidth: 7, borderColor: colors.ink },
});
