import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SheetModal, SheetPanel } from '../components/BottomSheet';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { PillButton } from '../components/PillButton';
import { DEFAULT_CATEGORIES, makerOf } from '../lib/categories';
import type { Product } from '../lib/products';
import { filterOptions, fixFilter, matchFilter, NO_FILTER, usedCategories, type ProductFilter } from '../lib/search';
import { font } from '../theme';

type Props = { visible: boolean; products: Product[]; value: ProductFilter; onApply: (f: ProductFilter) => void; onClose: () => void };

/** Filter di Catat transaksi (Nuril 27 Des, docs/design/filter-produk/filter.png). */
export function FilterSheet({ visible, ...rest }: Props) {
  return (
    <SheetModal visible={visible} onClose={rest.onClose}>
      {visible ? <Panel {...rest} /> : null}
    </SheetModal>
  );
}

function Panel({ products, value, onApply, onClose }: Omit<Props, 'visible'>) {
  const [f, setF] = useState(value);
  const set = (change: Partial<ProductFilter>) => setF(fixFilter(products, { ...f, ...change }));
  const { provider, source } = filterOptions(products, f);
  const makerLabel = makerOf(products.find((p) => p.category === f.category)?.type ?? 'digital', f.category ?? '')?.label ?? 'Provider';
  const count = products.filter((p) => matchFilter(p, f)).length;
  return (
    <SheetPanel
      title="Filter"
      onClose={onClose}
      footer={
        <View style={styles.buttons}>
          <PillButton title="Hapus filter" variant="secondary" onPress={() => onApply(NO_FILTER)} style={styles.clear} />
          <PillButton title={`Tampilkan ${count} produk`} onPress={() => onApply(f)} style={styles.show} />
        </View>
      }
    >
      <Group title="Kategori" items={usedCategories(products, DEFAULT_CATEGORIES)} value={f.category} onChange={(category) => set({ category })} />
      {provider.length ? <Group title={makerLabel} items={provider} value={f.provider} onChange={(v) => set({ provider: v })} /> : null}
      {source.length ? <Group title="Sumber modal" items={source} value={f.source} onChange={(v) => set({ source: v })} /> : null}
    </SheetPanel>
  );
}

function Group({ title, items, value, onChange }: { title: string; items: string[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <Card style={styles.card}>
      <Text style={font(700, 15)}>{title}</Text>
      <View style={styles.wrap}>
        <Chip onCard label="Semua" selected={!value} onPress={() => onChange(null)} />
        {items.map((v) => (
          <Chip key={v} onCard label={v} selected={v === value} onPress={() => onChange(v === value ? null : v)} />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 24 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
  clear: { flex: 1, paddingHorizontal: 8 },
  show: { flex: 1.5, paddingHorizontal: 8 },
});
