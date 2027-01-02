import { doc, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { useProductsLive } from './products';
import { useDaySalesLive } from './sales';
import { useWalletsLive } from './walletStore';

/** Tanpa jumlah: satu penjualan mengubah beberapa dokumen sekaligus, jadi angkanya tidak pernah sama dengan jumlah transaksi. */
export type SyncStatus = { state: 'synced' | 'offline' | 'pending' };

// Objek tetap: status yang sama tidak membuat layar dihitung ulang.
const PENDING: SyncStatus = { state: 'pending' };
const OFFLINE: SyncStatus = { state: 'offline' };
const SYNCED: SyncStatus = { state: 'synced' };
const UNKNOWN = { pending: false, sure: false };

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
  // Produk, dompet, dan penjualan hari ini: pembacaan yang sama dengan halamannya, tidak dibaca dua kali.
  const all = [useProductsLive(bizId), useWalletsLive(bizId), useDaySalesLive(bizId, today), useBusinessSent(bizId)];
  return all.some((s) => s.pending) ? PENDING : all.some((s) => !s.sure) ? OFFLINE : SYNCED;
}

function useBusinessSent(bizId: string) {
  const [sent, setSent] = useState(UNKNOWN);
  useEffect(
    () =>
      onSnapshot(
        doc(getFirestore(), `businesses/${bizId}`),
        { includeMetadataChanges: true },
        (s) => {
          const next = { pending: s.metadata.hasPendingWrites, sure: !s.metadata.fromCache };
          setSent((old) => (old.pending === next.pending && old.sure === next.sure ? old : next));
        },
        () => undefined,
      ),
    [bizId],
  );
  return sent;
}
