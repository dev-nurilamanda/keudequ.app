import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut as fbSignOut,
  type User,
} from '@react-native-firebase/auth';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

/**
 * Isi dengan "Web client ID" (OAuth client type 3) dari google-services.json
 * atau Firebase Console → Authentication → Google.
 */
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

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
  if (!isSuccessResponse(res) || !res.data.idToken) return null; // dibatalkan pengguna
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
