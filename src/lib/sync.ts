import { collection, getFirestore, onSnapshot, query, where } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { startOfDay } from './sales';

export type SyncStatus =
  | { state: 'synced' }
  | { state: 'offline' }
  | { state: 'pending'; count: number };

/**
 * Status sinkron untuk UI offline-first:
 *  - pending: ada perubahan lokal yang belum diterima server (produk / penjualan hari ini)
 *  - offline: data hanya dari cache (belum ada konfirmasi server)
 *  - synced : semua tersimpan di server
 */
export function useSyncStatus(bizId: string): SyncStatus {
  const [products, setProducts] = useState({ pending: 0, fromCache: true });
  const [sales, setSales] = useState({ pending: 0, fromCache: true });

  useEffect(() => {
    const db = getFirestore();
    const opts = { includeMetadataChanges: true };
    const unsubProducts = onSnapshot(
      query(collection(db, `businesses/${bizId}/products`)),
      opts,
      (s) =>
        setProducts({
          pending: s.docs.filter((d) => d.metadata.hasPendingWrites).length,
          fromCache: s.metadata.fromCache,
        }),
      () => undefined,
    );
    const unsubSales = onSnapshot(
      query(collection(db, `businesses/${bizId}/sales`), where('clientCreatedAt', '>=', startOfDay())),
      opts,
      (s) =>
        setSales({
          pending: s.docs.filter((d) => d.metadata.hasPendingWrites).length,
          fromCache: s.metadata.fromCache,
        }),
      () => undefined,
    );
    return () => {
      unsubProducts();
      unsubSales();
    };
  }, [bizId]);

  const count = products.pending + sales.pending;
  if (count > 0) return { state: 'pending', count };
  if (products.fromCache || sales.fromCache) return { state: 'offline' };
  return { state: 'synced' };
}
