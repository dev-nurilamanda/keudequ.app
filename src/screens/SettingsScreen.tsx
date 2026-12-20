import type { User } from '@react-native-firebase/auth';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { Card, Divider } from '../components/Card';
import { PillButton } from '../components/PillButton';
import { Screen } from '../components/Screen';
import { SettingsRow } from '../components/SettingsRow';
import { SyncBadge } from '../components/SyncBadge';
import type { Business } from '../lib/business';
import { signOut } from '../lib/firebase';
import type { SyncStatus } from '../lib/sync';
import { font, type } from '../theme';
import { BusinessNameSheet } from './BusinessNameSheet';
import { ExportSheet } from './ExportSheet';
import { DiscountSheet } from './DiscountSheet';
import { TariffSheet } from './TariffSheet';
import { formatNumber } from '../lib/format';

type Props = { user: User; business: Business; buildLabel: string; sync: SyncStatus };

const SYNC_TEXT: Record<SyncStatus['state'], string> = {
  synced: 'Semua tersimpan di server',
  pending: 'Ada data belum terkirim',
  offline: 'Offline — tersimpan di HP',
};

/** Pengaturan: akun di atas, lalu pengaturan usaha. Tiap bagian dibuka di halaman sendiri. */
export function SettingsScreen({ user, business, buildLabel, sync }: Props) {
  const [open, setOpen] = useState<'name' | 'export' | 'tariff' | 'discount' | null>(null);
  const isOwner = business.members[user.uid] === 'owner';
  const t = business.adminTariff;
  const pending = sync.state === 'pending' ? sync.count : 0;

  const confirmSignOut = () => {
    // Data yang belum terkirim tetap aman di HP, tapi pengguna perlu tahu.
    const extra = pending ? `${pending} data belum terkirim. Terkirim saat kamu masuk lagi di HP ini.` : undefined;
    Alert.alert('Keluar dari KeudeQu?', extra, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <Screen title="Pengaturan">
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.profile}>
          <Avatar name={user.displayName} photoURL={user.photoURL} />
          <View style={styles.flex}>
            <Text style={font(700, 16)} numberOfLines={1}>{user.displayName ?? 'Tanpa nama'}</Text>
            <Text style={type.caption} numberOfLines={1}>{user.email}</Text>
          </View>
        </Card>

        <Text style={[type.section, styles.sectionTitle]}>Usaha</Text>
        <Card>
          <SettingsRow icon="storefront-outline" title="Nama usaha" value={business.name} onPress={() => setOpen('name')} />
          {isOwner ? (
            <>
              <Divider />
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
            </>
          ) : null}
        </Card>

        <Text style={[type.section, styles.sectionTitle]}>Data</Text>
        <Card>
          <SettingsRow icon="cloud-outline" title={SYNC_TEXT[sync.state]} right={<SyncBadge status={sync} compact />} />
          <Divider />
          <SettingsRow icon="download-outline" title="Ekspor data" value="CSV" onPress={() => setOpen('export')} />
        </Card>

        <View style={{ height: 12 }} />
        <PillButton title="Keluar" variant="danger" onPress={confirmSignOut} />
        <Text style={[type.tiny, styles.center]}>{buildLabel}</Text>
      </ScrollView>

      <BusinessNameSheet visible={open === 'name'} business={business} onClose={() => setOpen(null)} />
      <ExportSheet visible={open === 'export'} business={business} onClose={() => setOpen(null)} />
      <TariffSheet visible={open === 'tariff'} business={business} onClose={() => setOpen(null)} />
      <DiscountSheet visible={open === 'discount'} business={business} onClose={() => setOpen(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  flex: { flex: 1 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 12 },
  center: { textAlign: 'center' },
});
