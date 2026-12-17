import {
  collection,
  doc,
  getFirestore,
  increment,
  serverTimestamp,
  writeBatch,
} from '@react-native-firebase/firestore';

/**
 * Pencatatan penjualan yang AMAN OFFLINE.
 *
 * Aturan (lihat docs/adr/003-offline-first.md):
 *  - ID dibuat di perangkat (doc().id) → transaksi langsung punya ID walau offline.
 *  - Stok & ringkasan pakai increment() → bisa digabung saat sinkron.
 *  - TIDAK memakai runTransaction() → transaction GAGAL saat offline.
 *  - Jangan `await` commit() untuk UI: saat offline, promise baru selesai
 *    setelah server menerima. Data lokal sudah tersimpan seketika.
 *
 * Struktur data:
 *   businesses/{bizId}/products/{productId}   { name, price, stock }
 *   businesses/{bizId}/sales/{saleId}         { items, total, createdAt, ... }
 *   businesses/{bizId}/dailySummary/{yyyy-mm-dd} { total, count }
 */
export type SaleItem = { productId: string; name: string; price: number; qty: number };

export type RecordSaleInput = {
  businessId: string;
  cashierUid: string;
  items: SaleItem[];
  /** Stok lokal saat ini, untuk peringatan stok minus (ADR-004). */
  stockSnapshot?: Record<string, number>;
};

export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function recordSale({ businessId, cashierUid, items, stockSnapshot = {} }: RecordSaleInput) {
  if (items.length === 0) throw new Error('Keranjang kosong');
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const saleRef = doc(collection(db, `${biz}/sales`));
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);

  // ADR-004: penjualan TIDAK ditolak walau stok kurang — dicatat & ditandai.
  const negativeStock = items
    .filter((i) => (stockSnapshot[i.productId] ?? Infinity) - i.qty < 0)
    .map((i) => i.productId);

  const batch = writeBatch(db);
  batch.set(saleRef, {
    items,
    total,
    cashierUid,
    createdAt: serverTimestamp(),
    clientCreatedAt: Date.now(), // tetap ada urutan walau belum sinkron
    negativeStock,
  });
  for (const i of items) {
    batch.update(doc(db, `${biz}/products/${i.productId}`), { stock: increment(-i.qty) });
  }
  batch.set(
    doc(db, `${biz}/dailySummary/${dayKey()}`),
    { total: increment(total), count: increment(1) },
    { merge: true },
  );

  const synced = batch.commit(); // sengaja tidak di-await oleh pemanggil UI
  return { saleId: saleRef.id, total, negativeStock, synced };
}
