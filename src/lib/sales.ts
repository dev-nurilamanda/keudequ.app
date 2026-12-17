import {
  collection,
  doc,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { cartProfit, cartTotal, type Cart } from './cart';
import type { ProductType } from './products';

/**
 * Pencatatan penjualan yang AMAN OFFLINE (ADR-003) dan single entry (ADR-006).
 *  - ID dibuat di perangkat; stok & ringkasan pakai increment(); tanpa runTransaction().
 *  - UI tidak menunggu commit(): saat offline promise baru selesai setelah tersinkron.
 *  - Stok hanya berkurang untuk barang fisik (ADR-007).
 */
export type PaymentMethod = 'cash' | 'transfer' | 'qris';

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tunai',
  transfer: 'Transfer',
  qris: 'QRIS',
};

export type SaleItem = {
  productId: string;
  name: string;
  type: ProductType;
  price: number;
  cost?: number;
  qty: number;
};

export type Sale = {
  id: string;
  items: SaleItem[];
  total: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paid: number;
  change: number;
  clientCreatedAt: number;
  negativeStock: string[];
  /** true = belum diterima server. */
  pending: boolean;
};

export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function startOfDay(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export type RecordSaleInput = {
  businessId: string;
  cashierUid: string;
  cart: Cart;
  paymentMethod: PaymentMethod;
  paid: number;
  /** Stok lokal saat ini, untuk menandai stok minus (ADR-004). */
  stockOf: (productId: string) => number | undefined;
};

export function recordSale({ businessId, cashierUid, cart, paymentMethod, paid, stockOf }: RecordSaleInput) {
  if (cart.length === 0) throw new Error('Keranjang kosong');
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const saleRef = doc(collection(db, `${biz}/sales`));
  const total = cartTotal(cart);
  const profit = cartProfit(cart);

  const items: Record<string, unknown>[] = cart.map((l) => {
    const it: Record<string, unknown> = {
      productId: l.productId,
      name: l.name,
      type: l.type,
      price: l.price,
      qty: l.qty,
    };
    if (l.cost !== undefined) it.cost = l.cost;
    return it;
  });

  // ADR-004: penjualan TIDAK ditolak walau stok kurang — dicatat & ditandai.
  const negativeStock = cart
    .filter((l) => l.type === 'goods' && (stockOf(l.productId) ?? Infinity) - l.qty < 0)
    .map((l) => l.productId);

  const batch = writeBatch(db);
  batch.set(saleRef, {
    items,
    total,
    profit,
    paymentMethod,
    paid,
    change: Math.max(0, paid - total),
    cashierUid,
    createdAt: serverTimestamp(),
    clientCreatedAt: Date.now(),
    day: dayKey(),
    negativeStock,
  });
  for (const l of cart) {
    if (l.type !== 'goods') continue;
    batch.update(doc(db, `${biz}/products/${l.productId}`), { stock: increment(-l.qty) });
  }
  batch.set(
    doc(db, `${biz}/dailySummary/${dayKey()}`),
    {
      total: increment(total),
      count: increment(1),
      profit: increment(profit),
      byMethod: { [paymentMethod]: increment(total) },
    },
    { merge: true },
  );

  const synced = batch.commit(); // sengaja tidak di-await oleh UI
  return { saleId: saleRef.id, total, negativeStock, synced };
}

function toSale(id: string, d: Record<string, unknown>, pending: boolean): Sale {
  return {
    id,
    items: (d.items as SaleItem[]) ?? [],
    total: Number(d.total ?? 0),
    profit: Number(d.profit ?? 0),
    paymentMethod: (d.paymentMethod as PaymentMethod) ?? 'cash',
    paid: Number(d.paid ?? d.total ?? 0),
    change: Number(d.change ?? 0),
    clientCreatedAt: Number(d.clientCreatedAt ?? 0),
    negativeStock: (d.negativeStock as string[]) ?? [],
    pending,
  };
}

/** Penjualan sejak awal hari ini, terbaru dulu, termasuk yang belum tersinkron. */
export function useTodaySales(bizId: string, max = 200) {
  const [sales, setSales] = useState<Sale[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getFirestore(), `businesses/${bizId}/sales`),
          where('clientCreatedAt', '>=', startOfDay()),
          orderBy('clientCreatedAt', 'desc'),
          limit(max),
        ),
        { includeMetadataChanges: true },
        (snap) => setSales(snap.docs.map((d) => toSale(d.id, d.data(), d.metadata.hasPendingWrites))),
        () => setSales([]),
      ),
    [bizId, max],
  );
  return sales;
}
