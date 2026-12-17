import { doc, getFirestore, onSnapshot, setDoc, serverTimestamp } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

export type Business = {
  id: string;
  name: string;
  ownerUid: string;
  members: Record<string, 'owner' | 'cashier'>;
};

export type BusinessState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'ready'; business: Business }
  | { status: 'error'; message: string };

/**
 * ID usaha milik pemilik = UID-nya (ADR-005).
 * ID yang bisa ditebak membuat "cek sudah punya usaha?" aman saat offline:
 * tidak ada query, tidak ada risiko usaha ganda bila dibuat dua kali tanpa sinyal.
 */
export const businessIdFor = (uid: string) => uid;

export function useBusiness(uid: string): BusinessState {
  const [state, setState] = useState<BusinessState>({ status: 'loading' });

  useEffect(() => {
    const ref = doc(getFirestore(), `businesses/${businessIdFor(uid)}`);
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          // Cache kosong & belum ada jawaban server → jangan buru-buru bilang "belum punya".
          if (snap.metadata.fromCache) return;
          setState({ status: 'none' });
          return;
        }
        setState({ status: 'ready', business: { id: snap.id, ...(snap.data() as Omit<Business, 'id'>) } });
      },
      (e) => setState({ status: 'error', message: e.message }),
    );
  }, [uid]);

  return state;
}

export function createBusiness(uid: string, name: string) {
  const ref = doc(getFirestore(), `businesses/${businessIdFor(uid)}`);
  // Tidak di-await: saat offline, promise baru selesai setelah tersinkron.
  return setDoc(ref, {
    name: name.trim(),
    ownerUid: uid,
    members: { [uid]: 'owner' },
    createdAt: serverTimestamp(),
  });
}
