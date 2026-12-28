import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomEdge, RISE } from '../components/BottomEdge';
import { Card, Divider } from '../components/Card';
import { RoundButton } from '../components/RoundButton';
import { displayVersion, formatBuiltAt, versionReport, type BuildInfo } from '../lib/buildInfo';
import { colors, font, pressedBg, pressedScale, radius, type } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const CHANNEL: Record<BuildInfo['channel'], { label: string; bg: string; fg: string }> = {
  rilis: { label: 'Rilis', bg: '#E6F4EC', fg: colors.profit },
  uji: { label: 'Uji', bg: '#FFF1D6', fg: colors.debt },
  dev: { label: 'Dev', bg: colors.field, fg: colors.muted },
};

/** Halaman Tentang aplikasi (draf tentang.png, teks penutup pilihan C — Nuril 21 Des). */
export function AboutPage({ build, onBack }: { build: BuildInfo; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState<'commit' | 'all' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (what: 'commit' | 'all') => {
    await Clipboard.setStringAsync(what === 'commit' ? build.commit : versionReport(build));
    setCopied(what);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2500);
  };
  const ch = CHANNEL[build.channel];
  const version = displayVersion(build);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <RoundButton name="chevron-back" label="Kembali" onPress={onBack} />
        <Text style={[type.navTitle, styles.headTitle]} accessibilityRole="header">Tentang aplikasi</Text>
        <View style={{ width: 44 }} />
      </View>
      <BottomEdge>
        {(space) => (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space + RISE }]}>
            <View style={styles.hero}>
              <Image source={require('../../assets/icon.png')} style={styles.icon} accessibilityIgnoresInvertColors />
              <Text style={font(800, 26)}>KeudeQu</Text>
              <Text style={font(500, 14, colors.muted)}>Catat penjualan, tahu untungnya.</Text>
              <View style={styles.pills}>
                <Text style={[font(700, 12.5, '#FFFFFF'), styles.pill, { backgroundColor: colors.ink }]}>Versi {version}</Text>
                <Text style={[font(700, 12.5, ch.fg), styles.pill, { backgroundColor: ch.bg }]}>{ch.label}</Text>
              </View>
            </View>

            <Text style={[type.section, styles.sectionTitle]}>Informasi versi</Text>
            <Card>
              <InfoRow icon="layers-outline" label="Versi" value={version} />
              <Divider />
              <InfoRow icon="hammer-outline" label="Build" value={build.build ?? '—'} />
              <Divider />
              <InfoRow
                icon="git-commit-outline"
                label="Kode versi"
                value={build.commit}
                mono
                right={
                  <Pressable
                    onPress={() => copy('commit')}
                    accessibilityRole="button"
                    accessibilityLabel="Salin kode versi"
                    hitSlop={8}
                    style={({ pressed }) => [styles.copyBtn, pressed && { backgroundColor: '#D3EDDF', ...pressedScale }]}
                  >
                    <Ionicons name={copied === 'commit' ? 'checkmark' : 'copy-outline'} size={16} color={colors.profit} />
                  </Pressable>
                }
              />
              <Divider />
              <InfoRow icon="calendar-outline" label="Tanggal build" value={formatBuiltAt(build.builtAt)} />
            </Card>

            <Pressable
              onPress={() => copy('all')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.copyAll, pressed && { backgroundColor: pressedBg(colors.card), ...pressedScale }]}
            >
              <Ionicons name={copied === 'all' ? 'checkmark' : 'copy-outline'} size={18} color={colors.ink} />
              <Text style={font(700, 14.5)}>{copied === 'all' ? 'Info versi disalin' : 'Salin info versi untuk laporan bug'}</Text>
            </Pressable>
            {build.channel === 'uji' ? (
              <Text style={[type.caption, styles.center]}>Label Uji = APK percobaan, belum rilis resmi.</Text>
            ) : null}

            <View style={styles.footer}>
              <Text style={[font(600, 13.5, colors.ink), styles.center]}>Dari konter kecil di Aceh, untuk usaha kecil di mana saja.</Text>
              <Text style={[type.caption, styles.center]}>© {new Date().getFullYear()} KeudeQu · oleh Nuril Amanda</Text>
            </View>
          </ScrollView>
        )}
      </BottomEdge>
    </View>
  );
}

function InfoRow({ icon, label, value, mono, right }: { icon: IconName; label: string; value: string; mono?: boolean; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <Text style={[font(600, 15), styles.flex]}>{label}</Text>
      <Text style={mono ? [font(600, 14.5), styles.mono] : font(600, 14.5)} numberOfLines={1} selectable>
        {value}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  headTitle: { flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: 16, gap: 10 },
  hero: { alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: 4 },
  icon: { width: 92, height: 92, borderRadius: 26, marginBottom: 6 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 4 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5, overflow: 'hidden' },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  mono: { fontFamily: 'monospace', letterSpacing: 0.5 },
  copyBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E6F4EC', alignItems: 'center', justifyContent: 'center' },
  copyAll: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  center: { textAlign: 'center' },
  footer: { gap: 4, paddingTop: 16 },
});
