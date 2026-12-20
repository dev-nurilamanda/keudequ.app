import { collection, doc, getDocsFromServer, getFirestore, writeBatch } from '@react-native-firebase/firestore';
import type { ResetData, ResetPlan } from './reset';

/**
 * Ambil daftar data LANGSUNG dari server (bukan cache HP), supaya tidak ada yang terlewat.
 * Butuh internet: tanpa sinyal, getDocsFromServer gagal dan tidak ada yang dihapus.
 */
export async function fetchResetData(bizId: string): Promise<ResetData> {
  const db = getFirestore();
  const get = (name: string) => getDocsFromServer(collection(db, `businesses/${bizId}/${name}`));
  const [sales, journal, summaries, products, wallets] = await Promise.all([
    get('sales'),
    get('journal'),
    get('dailySummary'),
    get('products'),
    get('wallets'),
  ]);
  return {
    sales: sales.docs.map((d) => d.id),
    journal: journal.docs.map((d) => d.id),
    summaries: summaries.docs.map((d) => d.id),
    products: products.docs.map((d) => ({ id: d.id, type: String(d.data().type ?? 'goods') })),
    wallets: wallets.docs.map((d) => ({ id: d.id, kind: String(d.data().kind ?? 'bank') })),
  };
}

const CHUNK = 400; // batas Firestore 500 tulisan per batch

/** Jalankan rencana hapus: hapus & nol-kan dulu, lalu hapus dompet (rules: saldo harus sudah 0). */
export async function runReset(bizId: string, plan: ResetPlan) {
  const db = getFirestore();
  const ref = (path: string) => doc(db, `businesses/${bizId}/${path}`);
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [
    ...plan.deletes.map((p) => (b: ReturnType<typeof writeBatch>) => b.delete(ref(p))),
    ...plan.updates.map((u) => (b: ReturnType<typeof writeBatch>) => b.update(ref(u.path), u.data)),
  ];
  for (let i = 0; i < ops.length; i += CHUNK) {
    const b = writeBatch(db);
    ops.slice(i, i + CHUNK).forEach((op) => op(b));
    await b.commit();
  }
  if (plan.after.length) {
    const b = writeBatch(db);
    plan.after.forEach((p) => b.delete(ref(p)));
    await b.commit();
  }
}
