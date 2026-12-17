import { collection, getDocs, getFirestore, orderBy, query, where } from '@react-native-firebase/firestore';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { periodRange, periodSlug, productsCsv, salesCsv, type Period } from './export';
import type { Product } from './products';
import { dayKey, toSale } from './sales';

/**
 * Ekspor = ambil data → tulis CSV di folder cache → menu Bagikan Android
 * (WhatsApp, Drive, email, atau buka di Excel/Google Sheets).
 * Saat offline, Firestore membaca salinan di HP, jadi ekspor tetap jalan.
 */

/** "Konter Rilcell!" → "Konter-Rilcell". */
const slug = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'KeudeQu';

async function share(name: string, content: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Menu bagikan tidak tersedia di HP ini.');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: title });
}

/** Mengembalikan jumlah baris transaksi yang diekspor (0 = tidak ada file dibuat). */
export async function exportSales(bizId: string, bizName: string, period: Period) {
  const { from, to } = periodRange(period);
  const col = collection(getFirestore(), `businesses/${bizId}/sales`);
  const q =
    to === undefined
      ? query(col, where('clientCreatedAt', '>=', from), orderBy('clientCreatedAt'))
      : query(col, where('clientCreatedAt', '>=', from), where('clientCreatedAt', '<', to), orderBy('clientCreatedAt'));
  const snap = await getDocs(q);
  const sales = snap.docs.map((d) => toSale(d.id, d.data(), d.metadata.hasPendingWrites));
  if (!sales.length) return 0;
  await share(`${slug(bizName)}-penjualan-${periodSlug(period)}.csv`, salesCsv(sales), 'Ekspor penjualan');
  return sales.length;
}

export async function exportProducts(bizId: string, bizName: string) {
  const snap = await getDocs(collection(getFirestore(), `businesses/${bizId}/products`));
  const products = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product);
  if (!products.length) return 0;
  await share(`${slug(bizName)}-produk-${dayKey()}.csv`, productsCsv(products), 'Ekspor produk');
  return products.length;
}
