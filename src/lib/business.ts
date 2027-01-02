import { readSourceOrder } from './search';
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc, updateDoc } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { readAvatar, type AvatarId } from './avatars';
import type { PaymentAccount } from './ledger';
import { readDiscounts } from './discount';
import { readExpenseTypes, type ExpenseType } from './expenses';
import { readShare, type ShareRule } from './profitShare';
import { readRecon, type Checks, type ReconState } from './reconcile';
import { cleanProfile, readOwnerProfile, type OwnerProfile } from './profile';
import { readTariff, type AdminTariff } from './transfer';

export type Business = {
  id: string;
  name: string;
  ownerUid: string;
  members: Record<string, 'owner' | 'cashier'>;
  /** Tempat bayar selain tunai (bank, e-wallet). Diatur pemilik di Pengaturan → Akun pembayaran. */
  paymentAccounts: PaymentAccount[];
  /** Tarif admin Transfer & Tarik tunai (bawaan bila belum diatur). Diatur pemilik di Pengaturan. */
  adminTariff: AdminTariff;
  /** Daftar diskon siap pakai (rupiah), diatur pemilik di Pengaturan → Diskon. */
  discounts: number[];
  /** Jenis pengeluaran tambahan buatan pemilik (bawaan tidak disimpan). */
  expenseTypes: ExpenseType[];
  /** Nama & alamat pemilik, ditulis sendiri di Lainnya → Akun. */
  ownerProfile: OwnerProfile;
  /** Avatar pilihan pemilik; '' = foto akun Google. */
  ownerAvatar: AvatarId | '';
  /** Pembagian laba bersih (persen), diatur pemilik di Lainnya → Pembagian laba. */
  profitShare: ShareRule;
  /** Urutan kartu sumber modal di Catat transaksi (kunci nama sumber). */
  sourceOrder: string[];
  /** Hasil cek terakhir di Lainnya → Rekonsiliasi. */
  recon: ReconState;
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

/** Listener Firestore berhenti setelah error; `retry()` memasangnya kembali. */
export function useBusiness(uid: string): BusinessState & { retry: () => void } {
  const [state, setState] = useState<BusinessState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setState({ status: 'loading' });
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
        const d = snap.data() as Omit<Business, 'id'>;
        setState({
          status: 'ready',
          business: { ...d, id: snap.id, paymentAccounts: d.paymentAccounts ?? [], adminTariff: readTariff(d.adminTariff), discounts: readDiscounts(d.discounts), expenseTypes: readExpenseTypes(d.expenseTypes), ownerProfile: readOwnerProfile(d.ownerProfile), ownerAvatar: readAvatar(d.ownerAvatar), profitShare: readShare(d.profitShare), recon: readRecon(d.recon), sourceOrder: readSourceOrder(d.sourceOrder) },
        });
      },
      (e) =>
        setState({
          status: 'error',
          message: e.message.includes('permission-denied')
            ? 'Server menolak akses (permission-denied). Biasanya karena Firestore Rules terbaru belum di-Publish di Firebase Console.'
            : e.message,
        }),
    );
  }, [uid, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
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

export function renameBusiness(bizId: string, name: string) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { name: name.trim() });
}

export const MAX_PAYMENT_ACCOUNTS = 20;

/** ID pendek acak: nama akun boleh diganti tanpa memecah ringkasan harian lama. */
export const newAccountId = () => Math.random().toString(36).slice(2, 10);

export function setPaymentAccounts(bizId: string, accounts: PaymentAccount[]) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), {
    paymentAccounts: accounts.map((a) => ({ id: a.id, name: a.name.trim() })),
  });
}

export function setAdminTariff(bizId: string, t: AdminTariff) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { adminTariff: { ...t } });
}

export function setDiscounts(bizId: string, discounts: number[]) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { discounts: readDiscounts(discounts) });
}

export function setExpenseTypes(bizId: string, list: ExpenseType[]) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { expenseTypes: readExpenseTypes(list) });
}

export function setSourceOrder(bizId: string, sourceOrder: string[]) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { sourceOrder });
}

export function setOwnerProfile(bizId: string, p: OwnerProfile) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { ownerProfile: cleanProfile(p) });
}

export function setOwnerAvatar(bizId: string, avatar: AvatarId | '') {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { ownerAvatar: avatar });
}

export function setProfitShare(bizId: string, r: ShareRule) {
  return updateDoc(doc(getFirestore(), `businesses/${bizId}`), { profitShare: { ...readShare(r) } });
}

/** Simpan hasil cek yang baru saja; hasil dompet/produk lain tetap (merge). */
export function saveChecks(bizId: string, group: 'w' | 'p', list: Checks) {
  return setDoc(doc(getFirestore(), `businesses/${bizId}`), { recon: { [group]: list } }, { merge: true });
}
