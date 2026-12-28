import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { setDiscounts, type Business } from '../lib/business';
import { MAX_DISCOUNTS, readDiscounts } from '../lib/discount';
import { formatRupiah } from '../lib/format';
import { colors, font, type } from '../theme';

/**
 * Pengaturan → Diskon (pemilik). Kasir hanya MEMILIH dari daftar ini, tidak mengetik bebas,
 * supaya harga konsisten dan setiap diskon tercatat. "Bebas admin" selalu ada di Transfer.
 */
export function DiscountSheet({ visible, business, onClose }: { visible: boolean; business: Business; onClose: () => void }) {
  const [list, setList] = useState<number[]>(business.discounts);
  const [add, setAdd] = useState('');
  useEffect(() => {
    if (!visible) return;
    setList(business.discounts);
    setAdd('');
  }, [visible, business.discounts]);

  const addOne = () => {
    const n = Number(add || 0);
    if (!(n > 0)) return Alert.alert('Periksa lagi', 'Isi besar diskon.');
    if (list.includes(n)) return Alert.alert('Sudah ada', `${formatRupiah(n)} sudah ada di daftar.`);
    if (list.length >= MAX_DISCOUNTS) return Alert.alert('Daftar penuh', `Paling banyak ${MAX_DISCOUNTS} pilihan.`);
    setList(readDiscounts([...list, n]));
    setAdd('');
  };

  const save = () => {
    setDiscounts(business.id, list).catch((e: Error) => Alert.alert('Gagal menyimpan diskon', e.message));
    onClose();
  };

  return (
    <Sheet visible={visible} title="Diskon" onClose={onClose} footer={<PillButton title="Simpan" onPress={save} />}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.section, styles.title]}>Pilihan diskon</Text>
        <Card>
          {list.length ? (
            list.map((n, i) => (
              <View key={n}>
                {i ? <Divider /> : null}
                <View style={styles.row}>
                  <Text style={[font(600, 15), styles.flex]}>{formatRupiah(n)}</Text>
                  <Pressable
                    onPress={() => setList(list.filter((x) => x !== n))}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus diskon ${formatRupiah(n)}`}
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle" size={22} color={colors.muted} />
                  </Pressable>
                </View>
              </View>
            ))
          ) : (
            <Text style={[font(500, 14, colors.muted), styles.row]}>Belum ada. Baris Diskon disembunyikan di Pembayaran.</Text>
          )}
          <Divider />
          <View style={styles.row}>
            <Text style={[font(600, 15), styles.flex]}>Bebas admin</Text>
            <Text style={font(500, 12.5, colors.muted)}>selalu ada di Transfer</Text>
          </View>
        </Card>

        <Text style={[type.section, styles.title]}>Tambah pilihan</Text>
        <Card>
          <FormRow
            label="Besar diskon"
            info="Diskon mengurangi pendapatan dan untung, bukan beban. Pendapatan tetap dicatat penuh, diskonnya dicatat terpisah supaya Laporan jujur."
          >
            <MoneyInput value={add} onChangeText={setAdd} accessibilityLabel="Besar diskon baru" />
          </FormRow>
        </Card>
        <PillButton title="Tambah ke daftar" variant="secondary" onPress={addOne} />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
  title: { paddingHorizontal: 16, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56, paddingVertical: 12 },
  flex: { flex: 1 },
});
