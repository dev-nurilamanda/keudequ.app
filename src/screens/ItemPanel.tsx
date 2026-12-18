import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SheetPanel } from '../components/BottomSheet';
import { Card, Divider } from '../components/Card';
import { FormRow, MoneyInput } from '../components/FormRow';
import { PillButton } from '../components/PillButton';
import { Stepper } from '../components/Stepper';
import { validateLine, type CartLine } from '../lib/cart';
import { formatRupiah } from '../lib/format';
import { tracksStock, type Product } from '../lib/products';
import { colors, font } from '../theme';

type Props = {
  product: Product;
  /** Baris yang sudah ada di keranjang (mode ubah). */
  line?: CartLine;
  /** Total keranjang SELAIN produk ini — untuk label "Bayar semua". */
  otherTotal: number;
  onAdd: (line: CartLine) => void;
  onPayNow: (line: CartLine) => void;
  onRemove: () => void;
  onClose: () => void;
};

/** Isi satu produk: jumlah, modal satuan, harga jual satuan (desain sheet "Telkomsel 20rb"). */
export function ItemPanel({ product, line, otherTotal, onAdd, onPayNow, onRemove, onClose }: Props) {
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [cost, setCost] = useState(
    line ? String(line.cost) : product.cost !== undefined ? String(product.cost) : '',
  );
  const [price, setPrice] = useState(String(line?.price ?? (product.price || '')));
  const [tried, setTried] = useState(false);

  const err = validateLine({ qty, cost, price });
  const unitProfit = Number(price || 0) - Number(cost || 0);
  const total = Number(price || 0) * qty;
  const stock = product.stock ?? 0;
  const short = tracksStock(product) && stock - qty < 0;

  const build = (): CartLine | null => {
    setTried(true);
    if (err) return null;
    return {
      productId: product.id,
      name: product.name,
      type: product.type,
      price: Number(price),
      cost: Number(cost),
      qty,
      source: product.source,
    };
  };

  return (
    <SheetPanel
      title={product.name}
      subtitle={[product.source, product.category].filter(Boolean).join(' · ')}
      onClose={onClose}
      footer={
        <>
          {tried && err ? <Text style={[font(600, 13, colors.loss), styles.center]}>{err}</Text> : null}
          <PillButton
            title={`${otherTotal ? 'Bayar semua' : 'Bayar'} ${formatRupiah(total + otherTotal)}`}
            onPress={() => {
              const l = build();
              if (l) onPayNow(l);
            }}
          />
          <View style={styles.row2}>
            <PillButton
              style={styles.flex}
              variant="secondary"
              title={line ? 'Simpan & pilih lagi' : 'Tambah produk lain'}
              onPress={() => {
                const l = build();
                if (l) onAdd(l);
              }}
            />
            {line ? <PillButton style={styles.flex} variant="danger" title="Keluarkan" onPress={onRemove} /> : null}
          </View>
        </>
      }
    >
      <Card>
        <FormRow
          label="Jumlah"
          hint={tracksStock(product) ? `Stok ${stock}${product.unit ? ` ${product.unit}` : ''}` : undefined}
        >
          <Stepper value={qty} onChange={setQty} />
        </FormRow>
        <Divider />
        <FormRow label="Modal satuan">
          <MoneyInput value={cost} onChangeText={setCost} accessibilityLabel="Modal satuan" />
        </FormRow>
        <Divider />
        <FormRow label="Harga jual satuan">
          <MoneyInput value={price} onChangeText={setPrice} accessibilityLabel="Harga jual satuan" />
        </FormRow>
      </Card>

      {short ? (
        <Text style={[font(600, 12.5, colors.debt), styles.note]}>
          Stok tidak cukup. Penjualan tetap dicatat, stok jadi minus — cek lagi barangmu.
        </Text>
      ) : null}

      <Card style={styles.result}>
        <Text style={font(700, 15)}>{unitProfit < 0 ? 'Rugi' : 'Untung'}</Text>
        <Text style={font(800, 20, unitProfit < 0 ? colors.loss : colors.profit)}>
          {formatRupiah(Math.abs(unitProfit * qty))}
        </Text>
      </Card>
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row2: { flexDirection: 'row', gap: 8 },
  note: { marginHorizontal: 8 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16 },
});
