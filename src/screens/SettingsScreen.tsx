import { Ionicons } from '@expo/vector-icons';
import type { User } from '@react-native-firebase/auth';
import { memo, useEffect, useState, type ComponentProps } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { Card, Divider } from '../components/Card';
import { CountBadge } from '../components/CountBadge';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { PillButton } from '../components/PillButton';
import { RoundButton } from '../components/RoundButton';
import { Screen } from '../components/Screen';
import { SettingsRow } from '../components/SettingsRow';
import { SyncBadge } from '../components/SyncBadge';
import type { Business } from '../lib/business';
import { signOut } from '../lib/firebase';
import { useLoanJournals } from '../lib/walletStore';
import type { Note } from '../lib/notes';
import { accountTitle } from '../lib/profile';
import { RESET_OPTIONS, resetPlan, resetSummary, type ResetMode } from '../lib/reset';
import { fetchResetData, runReset } from '../lib/resetStore';
import type { Sale } from '../lib/ledger';
import type { Product } from '../lib/products';
import type { Wallet } from '../lib/wallets';
import { BUILD } from '../lib/currentBuild';
import type { SyncStatus } from '../lib/sync';
import { SubPage, useTabActive } from '../navigation/tabActive';
import { colors, font, pressedScale, type } from '../theme';
import { AvatarSheet } from './AvatarSheet';
import { MoneyCountSheet } from './MoneyCountSheet';
import { ProfileSheet } from './ProfileSheet';
import { DiscountSheet } from './DiscountSheet';
import { AboutPage } from './AboutPage';
import { ExportSheet } from './ExportSheet';
import { HistoryScreen } from './HistoryScreen';
import { LoansScreen } from './LoansScreen';
import { NotesScreen } from './NotesScreen';
import { ReconcileScreen } from './ReconcileScreen';
import { ReportsScreen } from './ReportsScreen';
import type { Replace } from './SaleDetailSheet';
import { ShareRuleSheet } from './ShareRuleSheet';
import { TariffSheet } from './TariffSheet';

type Props = {
  user: User;
  business: Business;
  sync: SyncStatus;
  todaySales: Sale[] | null;
  wallets: Wallet[] | null;
  products: Product[] | null;
  productExists: (id: string) => boolean;
  onReplace: (r: Replace) => void;
  /** "Lihat transaksi" di Laporan → tab Penjualan pada hari itu. */
  onOpenDay: (day: string) => void;
  /** Ketuk dompet di Laporan → mutasinya di tab Dompet. */
  onOpenWallet: (id: string) => void;
  /** "Buka Pelunasan" di Laporan. */
  onSettle: () => void;
  /** Pengingat yang belum selesai (pemilik). */
  notes: { notes: Note[] | null; error: string };
  /** Notifikasi Pengingat diketuk → buka halamannya. Objek baru tiap ketukan. */
  notesRequest: object | null;
};

const SYNC_TEXT: Record<SyncStatus['state'], string> = {
  synced: 'Semua tersimpan di server',
  pending: 'Ada data belum terkirim',
  offline: 'Offline, tersimpan di HP',
};
const SYNC_SUB: Record<SyncStatus['state'], string> = {
  synced: 'Data di HP ini sama dengan di server.',
  pending: 'Masih menunggu terkirim. Biarkan HP tersambung internet.',
  offline: 'Belum tersambung ke server. Terkirim saat ada sinyal.',
};

/**
 * Baris menu bersih, tanpa nilai di kanan (Nuril 25 Des).
 * Tab "Lainnya" (dulu Pengaturan): akun paling atas (judul bagian = nama pemilik), lalu Catatan usaha
 * (Laporan), Pengaturan, Data. Akun, Laporan & Data dibuka sebagai halaman sendiri; Pengeluaran jadi tab (Nuril 21 Des).
 */
export const SettingsScreen = memo(function SettingsScreen({ user, business, sync, todaySales, wallets, products, productExists, onReplace, onOpenDay, onOpenWallet, onSettle, notes, notesRequest }: Props) {
  const [open, setOpen] = useState<'export' | 'tariff' | 'discount' | 'share' | 'money' | null>(null);
  const [page, setPage] = useState<'account' | 'reports' | 'recon' | 'history' | 'notes' | 'loans' | 'data' | 'about' | null>(null);
  const [seenRequest, setSeenRequest] = useState<object | null>(null);
  if (notesRequest !== seenRequest) {
    setSeenRequest(notesRequest);
    setOpen(null);
    setPage('notes');
  }
  // Dibuka dari Laporan (laci belum dihitung) → tombol kembali ke Laporan.
  const [fromReports, setFromReports] = useState(false);
  const openRecon = (from: boolean) => {
    setFromReports(from);
    setPage('recon');
  };
  const upper = page === 'recon' && fromReports ? 'reports' : null;
  const isOwner = business.members[user.uid] === 'owner';
  const loans = useLoanJournals(business.id, isOwner);
  const pending = sync.state === 'pending';
  const title = isOwner ? accountTitle(business.ownerProfile, user.displayName) : (user.displayName ?? 'Akun');

  const tabActive = useTabActive();
  // Tombol kembali HP: tutup halaman Akun / Laporan / Data dulu, bukan keluar aplikasi.
  // Hanya bila tab ini yang terlihat (tab lain tetap ter-mount di belakang).
  useEffect(() => {
    if (!tabActive || !page) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(upper);
      return true;
    });
    return () => sub.remove();
  }, [page, upper, tabActive]);

  const confirmSignOut = () => {
    // Data yang belum terkirim tetap aman di HP, tapi pengguna perlu tahu.
    const extra = pending ? 'Ada data yang belum terkirim. Terkirim saat kamu masuk lagi di HP ini.' : undefined;
    Alert.alert('Keluar dari KeudeQu?', extra, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const inner = () => {
    if (page === 'account') {
      return <AccountPage user={user} business={business} isOwner={isOwner} title={title} onSignOut={confirmSignOut} onBack={() => setPage(null)} />;
    }
    if (page === 'about') {
      return <AboutPage build={BUILD} onBack={() => setPage(null)} />;
    }
    if (page === 'data') {
      return <DataPage business={business} isOwner={isOwner} sync={sync} onBack={() => setPage(null)} />;
    }
    if (page === 'reports') {
      return (
        <ReportsScreen
          uid={user.uid}
          isOwner={isOwner}
          bizId={business.id}
          todaySales={todaySales}
          wallets={wallets}
          shareRule={business.profitShare}
          sync={sync}
          onOpenDay={onOpenDay}
          onOpenWallet={onOpenWallet}
          onSettle={onSettle}
          onReconcile={() => openRecon(true)}
          onBack={() => setPage(null)}
        />
      );
    }

    if (page === 'recon' && isOwner) {
      return <ReconcileScreen bizId={business.id} uid={user.uid} wallets={wallets} products={products} recon={business.recon} onBack={() => setPage(upper)} />;
    }

    if (page === 'notes' && isOwner) {
      return <NotesScreen bizId={business.id} open={notes.notes} error={notes.error} onBack={() => setPage(null)} />;
    }

    if (page === 'loans' && isOwner) {
      return <LoansScreen bizId={business.id} uid={user.uid} wallets={wallets} journals={loans.journals} error={loans.error} onBack={() => setPage(null)} />;
    }

    if (page === 'history') {
      return (
        <HistoryScreen
          uid={user.uid}
          ownerUid={business.ownerUid}
          isOwner={isOwner}
          bizId={business.id}
          todaySales={todaySales}
          wallets={wallets}
          sync={sync}
          productExists={productExists}
          onReplace={onReplace}
          onBack={() => setPage(null)}
        />
      );
    }
    return null;
  };
  const sub = inner();
  if (sub) return <SubPage>{sub}</SubPage>;

  return (
    <Screen title="Lainnya">
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <Text style={[type.section, styles.sectionTitle]} numberOfLines={1}>{title}</Text>
            <Card>
              <Pressable
                onPress={() => setPage('account')}
                accessibilityRole="button"
                accessibilityLabel={`Akun ${title}`}
                style={({ pressed }) => [styles.profile, pressed && { backgroundColor: colors.pressed }]}
              >
                <Avatar name={title} photoURL={user.photoURL} avatar={isOwner ? business.ownerAvatar : ''} size={48} />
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
              {isOwner ? (
                <>
                  <SettingsRow
                    icon="notifications-outline"
                    title="Pengingat"
                    accessibilityHint={notes.notes?.length ? `${notes.notes.length} belum selesai` : undefined}
                    right={<CountBadge count={notes.notes?.length ?? 0} />}
                    onPress={() => setPage('notes')}
                  />
                  <Divider />
                  <SettingsRow icon="people-outline" title="Piutang" onPress={() => setPage('loans')} />
                  <Divider />
                </>
              ) : null}
              <SettingsRow icon="bar-chart-outline" title="Laporan" onPress={() => setPage('reports')} />
              <Divider />
              <SettingsRow icon="time-outline" title="Riwayat" onPress={() => setPage('history')} />
              <Divider />
              {isOwner ? (
                <>
                  <SettingsRow icon="checkmark-done-outline" title="Rekonsiliasi" onPress={() => openRecon(false)} />
                  <Divider />
                </>
              ) : null}
              <SettingsRow icon="calculator-outline" title="Hitung uang" onPress={() => setOpen('money')} />
            </Card>

            {isOwner ? (
              <>
                <Text style={[type.section, styles.sectionTitle]}>Pengaturan</Text>
                <Card>
                  <SettingsRow icon="swap-vertical-outline" title="Tarif admin transfer" onPress={() => setOpen('tariff')} />
                  <Divider />
                  <SettingsRow icon="pricetag-outline" title="Diskon" onPress={() => setOpen('discount')} />
                  <Divider />
                  <SettingsRow icon="pie-chart-outline" title="Pembagian laba" onPress={() => setOpen('share')} />
                </Card>
              </>
            ) : null}

            <Text style={[type.section, styles.sectionTitle]}>Data</Text>
            <Card>
              <SettingsRow
                icon="cloud-outline"
                title={SYNC_TEXT[sync.state]}
                right={<SyncBadge status={sync} compact quiet />}
                onPress={() => setPage('data')}
              />
              <Divider />
              <SettingsRow icon="download-outline" title="Ekspor data" onPress={() => setOpen('export')} />
            </Card>

            <Text style={[type.section, styles.sectionTitle]}>Aplikasi</Text>
            <Card>
              <SettingsRow icon="information-circle-outline" title="Tentang aplikasi" onPress={() => setPage('about')} />
            </Card>
          </ScrollView>
        )}
      </BottomEdge>

      <MoneyCountSheet visible={open === 'money'} onClose={() => setOpen(null)} />
      <ExportSheet visible={open === 'export'} business={business} isOwner={isOwner} onClose={() => setOpen(null)} />
      <TariffSheet visible={open === 'tariff'} business={business} onClose={() => setOpen(null)} />
      <ShareRuleSheet visible={open === 'share'} business={business} wallets={wallets} onClose={() => setOpen(null)} />
      <DiscountSheet visible={open === 'discount'} business={business} onClose={() => setOpen(null)} />
    </Screen>
  );
});

/** Halaman Akun: foto & akun Google, kartu Profil usaha (ketuk → ubah, pemilik), Keluar. */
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
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const p = business.ownerProfile;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.headTitle]} accessibilityRole="header">Akun</Text>
        <View style={{ width: 44 }} />
      </View>
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <View style={styles.big}>
              {/* Avatar tersimpan di dokumen usaha, jadi hanya pemilik yang bisa menggantinya. */}
              <Pressable
                onPress={() => setPicking(true)}
                disabled={!isOwner}
                accessibilityRole={isOwner ? 'button' : undefined}
                accessibilityLabel="Ganti avatar"
                style={({ pressed }) => pressed && pressedScale}
              >
                <Avatar name={title} photoURL={user.photoURL} avatar={isOwner ? business.ownerAvatar : ''} size={84} />
                {isOwner ? (
                  <View style={styles.pencil}>
                    <Ionicons name="pencil" size={14} color="#FFFFFF" />
                  </View>
                ) : null}
              </Pressable>
              <Text style={font(800, 19)} numberOfLines={1}>{title}</Text>
              <Text style={type.caption} numberOfLines={1}>Akun Google · {user.email}</Text>
            </View>
            <Card>
              <Pressable
                onPress={isOwner ? () => setEditing(true) : undefined}
                disabled={!isOwner}
                accessibilityRole={isOwner ? 'button' : undefined}
                accessibilityLabel="Profil usaha"
                style={({ pressed }) => pressed && { backgroundColor: colors.pressed }}
              >
                <View style={styles.profileHead}>
                  <Text style={[font(700, 13, colors.profit), styles.flex]}>Profil usaha</Text>
                  {isOwner ? (
                    <View style={styles.edit}>
                      <Ionicons name="create-outline" size={16} color={colors.profit} />
                      <Text style={font(600, 13, colors.profit)}>Ubah</Text>
                    </View>
                  ) : null}
                </View>
                <ProfileRow icon="storefront-outline" label="Nama usaha" value={business.name} />
                <Divider />
                <ProfileRow icon="person-outline" label="Nama pemilik" value={p.name} />
                <Divider />
                <ProfileRow icon="location-outline" label="Alamat" value={p.address} />
              </Pressable>
            </Card>
            <View style={{ height: 6 }} />
            <PillButton title="Keluar" variant="danger" onPress={onSignOut} />
          </ScrollView>
        )}
      </BottomEdge>
      <AvatarSheet visible={picking} bizId={business.id} current={business.ownerAvatar} name={title} photoURL={user.photoURL} onClose={() => setPicking(false)} />
      <ProfileSheet visible={editing} business={business} fallbackName={user.displayName ?? ''} onClose={() => setEditing(false)} />
    </View>
  );
}

function ProfileRow({ icon, label, value }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; value: string }) {
  return (
    <View style={styles.profileRow}>
      <View style={styles.profileIcon}>
        <Ionicons name={icon} size={19} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={font(500, 12.5, colors.muted)}>{label}</Text>
        <Text style={font(600, 15, value ? colors.ink : colors.muted)}>{value || 'Belum diisi'}</Text>
      </View>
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
  const pending = sync.state === 'pending';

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
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <Card style={styles.status}>
              <SyncBadge status={sync} compact />
              <View style={styles.flex}>
                <Text style={font(700, 15)}>{SYNC_TEXT[sync.state]}</Text>
                <Text style={type.caption}>{SYNC_SUB[sync.state]}</Text>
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
                    Tunggu semua data terkirim dulu — kalau tidak, data itu muncul lagi setelah dihapus.
                  </Text>
                ) : null}
                {busy ? <Text style={[font(600, 13, colors.muted), styles.center]}>{busy}</Text> : null}
                {done ? <Text style={[font(600, 13, colors.profit), styles.center]}>{done}</Text> : null}
                <PillButton title="Hapus data" variant="danger" onPress={start} disabled={!!busy || pending} />
                <Text style={[type.caption, styles.center]}>Hanya pemilik. Butuh internet. Ekspor CSV dulu bila masih ingin menyimpan datanya.</Text>
              </>
            ) : null}
          </ScrollView>
        )}
      </BottomEdge>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  headTitle: { flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: 16, gap: 10 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  badge: { backgroundColor: '#E6F4EC', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, overflow: 'hidden' },
  flex: { flex: 1 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12 },
  center: { textAlign: 'center' },
  big: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  pencil: { position: 'absolute', right: -4, bottom: -2, width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: colors.background, backgroundColor: colors.profit, alignItems: 'center', justifyContent: 'center' },
  profileHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  profileIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  option: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.card },
  optionOn: { borderColor: colors.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#B8BEC3', marginTop: 1 },
  radioOn: { borderWidth: 7, borderColor: colors.ink },
});
