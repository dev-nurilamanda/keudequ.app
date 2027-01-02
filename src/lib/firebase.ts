import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut as fbSignOut,
  type User,
} from '@react-native-firebase/auth';
import { enablePersistentCacheIndexAutoCreation, getFirestore, getPersistentCacheIndexManager } from '@react-native-firebase/firestore';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

/**
 * Isi dengan "Web client ID" (OAuth client type 3) dari google-services.json
 * atau Firebase Console → Authentication → Google.
 */
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

// Salinan data di HP diberi indeks sendiri oleh Firestore, supaya pencariannya tidak membaca seluruh koleksi.
try {
  const indexes = getPersistentCacheIndexManager(getFirestore());
  if (indexes) enablePersistentCacheIndexAutoCreation(indexes).catch(() => undefined);
} catch {
  // Hanya mempercepat: tanpa indeks pun semua data tetap terbaca.
}

GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });

export const auth = getAuth();

/**
 * Login Google → Firebase Auth.
 * Butuh internet SEKALI; setelah itu sesi tersimpan & app bisa dibuka offline.
 * Gagal "DEVELOPER_ERROR" di build release = SHA-1 release belum didaftarkan di Firebase.
 */
export async function signInWithGoogle(): Promise<User | null> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res)) return null; // pengguna menutup pemilih akun
  if (!res.data.idToken) {
    // Terjadi bila webClientId kosong/salah: Google tidak menerbitkan idToken.
    throw new Error(
      WEB_CLIENT_ID
        ? 'Google tidak mengirim idToken. Periksa Web client ID di Firebase.'
        : 'Web client ID kosong. Isi EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID lalu build ulang.',
    );
  }
  const credential = GoogleAuthProvider.credential(res.data.idToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

export async function signOut() {
  await GoogleSignin.signOut();
  await fbSignOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb);
}
