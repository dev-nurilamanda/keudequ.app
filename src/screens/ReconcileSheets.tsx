import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Card, Divider } from '../components/Card';
import { fieldError, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { saveChecks } from '../lib/business';
import { closeDay } from '../lib/day';
import { formatNumber, parseQty, qtyText } from '../lib/format';
import type { Product } from '../lib/products';
import { makeCheck, type Check, type Checks } from '../lib/reconcile';
import { formatShortDay, formatTime } from '../lib/reports';
import type { Wallet } from '../lib/wallets';
import { colors, font, pressedBg, pressedScale, type } from '../theme';

/** "02.30" bila hari ini, selain itu "26 Des". */
export const checkedWhen = (at: number) => (closeDay(new Date(at)) === closeDay() ? formatTime(at) : formatShortDay(closeDay(new Date(at))));

export function ReconTag({ tone, text }: { tone: 'ok' | 'diff' | 'todo'; text: string }) {
  const c = tone === 'ok' ? colors.profit : tone === 'diff' ? colors.loss : '#8A4B00';
  const bg = tone === 'ok' ? '#E6F4EC' : tone === 'diff' ? '#FDECEA' : '#FFF1DC';
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {tone === 'ok' ? <Ionicons name="checkmark" size={13} color={c} /> : null}
      <Text style={font(600, 12, c)} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const save = (bizId: string, group: 'w' | 'p', list: Checks) =>
  saveChecks(bizId, group, list).catch((e: Error) => Alert.alert('Gagal menyimpan hasil', e.message));

/** Isian awal: yang masih selisih ditampilkan lagi supaya tinggal dicocokkan ulang; yang lain kosong. */
const start = (ids: string[], checks: Checks) =>
  Object.fromEntries(ids.filter((id) => checks[id]?.diff).map((id) => [id, qtyText(checks[id].real)]));

/** Hasil di bawah isian. Catatan baru tampil sesudah dicocokkan (hitung tanpa mengintip). */
function Result({ check, typed, unit, cost }: { check?: Check; typed: number; unit?: string; cost?: number }) {
  if (!check) return null;
  const num = (n: number) => (unit === undefined ? formatNumber(n) : qtyText(n));
  // Isian diganti atau kosong: hasil lama tidak berlaku lagi.
  if (check.real !== typed) return Number.isNaN(typed) ? <Text style={type.caption}>Terakhir dicek {checkedWhen(check.at)}</Text> : null;
  const n = num(Math.abs(check.diff));
  const worth = cost && check.diff ? ` = ${formatNumber(Math.abs(check.diff) * cost)}` : '';
  return (
    <View style={styles.result}>
      <Text style={[type.caption, styles.flex]} numberOfLines={1}>
        Catatan {num(Math.round((check.real - check.diff) * 1000) / 1000)}{unit ? ` ${unit}` : ''} · {checkedWhen(check.at)}
      </Text>
      <ReconTag tone={check.diff ? 'diff' : 'ok'} text={check.diff ? `${check.diff < 0 ? 'Kurang' : 'Lebih'} ${n}${worth}` : 'Cocok'} />
    </View>
  );
}

/** Bank, E-wallet, atau Server: ketik saldo asli tiap dompet. Tidak mengubah saldo. */
export function WalletCheckSheet({ title, bizId, wallets, checks, onClose }: { title: string; bizId: string; wallets: Wallet[]; checks: Checks; onClose: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>(() => start(wallets.map((w) => w.id), checks));
  const filled = wallets.filter((w) => typed[w.id]);
  const check = () => {
    const at = Date.now();
    void save(bizId, 'w', Object.fromEntries(filled.map((w) => [w.id, makeCheck(Number(typed[w.id]), w.balance, at)])));
  };
  const off = wallets.some((w) => typed[w.id] && checks[w.id]?.diff && checks[w.id].real === Number(typed[w.id]));
  return (
    <Sheet visible title={title} onClose={onClose} footer={<PillButton title="Cocokkan" onPress={check} disabled={!filled.length} />}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.caption, styles.hint]}>Buka aplikasinya, lalu ketik saldo aslinya di sini.</Text>
        <Card>
          {wallets.map((w, i) => {
            const v = typed[w.id] ?? '';
            const c = checks[w.id];
            const real = v ? Number(v) : NaN;
            return (
              <View key={w.id}>
                {i ? <Divider /> : null}
                <View style={styles.item}>
                  <View style={styles.line}>
                    <Text style={[font(600, 15), styles.flex]} numberOfLines={2}>{w.name}</Text>
                    <MoneyInput value={v} onChangeText={(t) => setTyped({ ...typed, [w.id]: t })} accessibilityLabel={`Saldo asli ${w.name}`} error={!!c?.diff && c.real === real} />
                  </View>
                  <Result check={c} typed={real} />
                </View>
              </View>
            );
          })}
        </Card>
        {off ? <Text style={[type.caption, styles.hint]}>Cari sebabnya di riwayat aplikasinya, catat, lalu cocokkan lagi.</Text> : null}
      </ScrollView>
    </Sheet>
  );
}

/** Persediaan: hitung barang per produk, boleh dicicil. Tidak mengubah stok. */
export function StockCheckSheet({ bizId, products, checks, onClose }: { bizId: string; products: Product[]; checks: Checks; onClose: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>(() => start(products.map((p) => p.id), checks));
  const real = (id: string) => parseQty(typed[id] ?? '');
  const valid = (n: number) => Number.isFinite(n) && n >= 0;
  const filled = products.filter((p) => valid(real(p.id)));
  const wrong = products.some((p) => (typed[p.id] ?? '').trim() && !valid(real(p.id)));
  const set = (id: string, t: string) => setTyped({ ...typed, [id]: t });
  const step = (id: string, by: number) => set(id, qtyText(Math.max(0, Math.round(((valid(real(id)) ? real(id) : 0) + by) * 1000) / 1000)));
  const check = () => {
    if (wrong) return Alert.alert('Jumlah belum benar', 'Perbaiki isian yang bertanda merah.');
    const at = Date.now();
    void save(bizId, 'p', Object.fromEntries(filled.map((p) => [p.id, makeCheck(real(p.id), p.stock ?? 0, at)])));
  };
  const groups = [...new Set(products.map((p) => p.category))].map((name) => ({ name, list: products.filter((p) => p.category === name) }));
  const off = products.some((p) => checks[p.id]?.diff && checks[p.id].real === real(p.id));
  return (
    <Sheet
      visible
      title="Persediaan"
      onClose={onClose}
      footer={<PillButton title={filled.length ? `Cocokkan ${filled.length} dari ${products.length}` : 'Cocokkan'} onPress={check} disabled={!filled.length && !wrong} />}
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.caption, styles.hint]}>Hitung barang di rak, lalu ketik jumlahnya. Boleh dicicil.</Text>
        {off ? <Text style={[type.caption, styles.hint]}>Ada selisih: cari sebabnya, betulkan, lalu cocokkan lagi. Kalau barangnya memang hilang, ubah stoknya di tab Produk.</Text> : null}
        {groups.map((g) => (
          <View key={g.name} style={styles.group}>
            <Text style={[type.section, styles.hint]}>{g.name}</Text>
            <Card>
              {g.list.map((p, i) => {
                const c = checks[p.id];
                const n = real(p.id);
                const text = typed[p.id] ?? '';
                return (
                  <View key={p.id}>
                    {i ? <Divider /> : null}
                    <View style={styles.item}>
                      <View style={styles.line}>
                        <Text style={[font(600, 15), styles.flex]} numberOfLines={3}>{p.name}</Text>
                        <Step label="−" a11y={`Kurangi ${p.name}`} disabled={!(n > 0)} onPress={() => step(p.id, -1)} />
                        <TextInput
                          value={text}
                          onChangeText={(t) => set(p.id, t)}
                          keyboardType="decimal-pad"
                          placeholder="–"
                          placeholderTextColor={colors.muted}
                          selectTextOnFocus
                          accessibilityLabel={`Jumlah ${p.name}`}
                          style={[font(700, 18), styles.qty, text.trim() && !valid(n) ? fieldError : null]}
                        />
                        <Step label="+" a11y={`Tambah ${p.name}`} onPress={() => step(p.id, 1)} />
                      </View>
                      <Result check={c} typed={text.trim() ? (valid(n) ? n : -1) : NaN} unit={p.unit ?? 'pcs'} cost={p.cost} />
                    </View>
                  </View>
                );
              })}
            </Card>
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

function Step({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.step, pressed && { backgroundColor: pressedBg(colors.field), ...pressedScale }, disabled && { opacity: 0.4 }]}
    >
      <Text style={font(700, 20)}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, paddingTop: 4, gap: 10, paddingBottom: 24 },
  hint: { paddingHorizontal: 16 },
  group: { gap: 8, paddingTop: 4 },
  item: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  step: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  qty: { width: 62, height: 44, borderRadius: 14, backgroundColor: colors.field, textAlign: 'center', paddingHorizontal: 4, paddingVertical: 0 },
});
