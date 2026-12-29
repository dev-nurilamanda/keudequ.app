import { collection, doc, getFirestore, onSnapshot, query, where } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { fromDayKey } from './day';

/** Tanpa jumlah: satu penjualan mengubah beberapa dokumen sekaligus, jadi angkanya tidak pernah sama dengan jumlah transaksi. */
export type SyncStatus = { state: 'synced' | 'offline' | 'pending' };

type Source = { pending: boolean; fromCache: boolean };
type Name = 'products' | 'wallets' | 'business' | 'sales';
// Objek tetap: status yang sama tidak membuat layar dihitung ulang.
const PENDING: SyncStatus = { state: 'pending' };
const OFFLINE: SyncStatus = { state: 'offline' };
const SYNCED: SyncStatus = { state: 'synced' };
const UNKNOWN: Source = { pending: false, fromCache: true };

/**
 * Status sinkron untuk UI offline-first:
 *  - pending: ada perubahan lokal yang belum diterima server
 *  - offline: data hanya dari cache (belum ada konfirmasi server)
 *  - synced : semua tersimpan di server
 *
 * Dompet mewakili semua catatan uang: pengeluaran, pindah saldo, hitung laci, pelunasan bon, uang pemilik,
 * dan pembatalan transaksi hari lama selalu mengubah saldo dompet di batch yang sama. Dokumen usaha =
 * profil, tarif, diskon, jenis pengeluaran.
 */
export function useSyncStatus(bizId: string, today: string): SyncStatus {
  const [src, setSrc] = useState<Record<Name, Source>>({ products: UNKNOWN, wallets: UNKNOWN, business: UNKNOWN, sales: UNKNOWN });

  useEffect(() => {
    const db = getFirestore();
    const opts = { includeMetadataChanges: true };
    const put = (name: Name, next: Source) =>
      setSrc((s) => (s[name].pending === next.pending && s[name].fromCache === next.fromCache ? s : { ...s, [name]: next }));
    const watch = (name: Name, q: ReturnType<typeof query>) =>
      onSnapshot(
        q,
        opts,
        (s) => put(name, { pending: s.docs.some((d) => d.metadata.hasPendingWrites), fromCache: s.metadata.fromCache }),
        () => undefined,
      );
    const stops = [
      watch('products', query(collection(db, `businesses/${bizId}/products`))),
      watch('wallets', query(collection(db, `businesses/${bizId}/wallets`))),
      watch('sales', query(collection(db, `businesses/${bizId}/sales`), where('clientCreatedAt', '>=', fromDayKey(today).getTime()))),
      onSnapshot(
        doc(db, `businesses/${bizId}`),
        opts,
        (s) => put('business', { pending: s.metadata.hasPendingWrites, fromCache: s.metadata.fromCache }),
        () => undefined,
      ),
    ];
    return () => stops.forEach((stop) => stop());
  }, [bizId, today]);

  const all = Object.values(src);
  return all.some((s) => s.pending) ? PENDING : all.some((s) => s.fromCache) ? OFFLINE : SYNCED;
}
