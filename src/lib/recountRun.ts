import { collection, doc, getDocsFromServer, getFirestore, writeBatch } from '@react-native-firebase/firestore';
import { recountPlan, type DayTotals, type RecountPlan } from './recount';
import { toSale } from './sales';

/**
 * Hitung ulang (Pengaturan → Data, pemilik): baca dari SERVER, bukan salinan di HP.
 * Salinan HP bisa belum lengkap; menulis angka hasil data yang tidak lengkap justru merusak.
 */
export async function loadRecountPlan(bizId: string): Promise<RecountPlan> {
  const db = getFirestore();
  const base = `businesses/${bizId}`;
  const [sales, products, summaries] = await Promise.all([
    getDocsFromServer(collection(db, `${base}/sales`)),
    getDocsFromServer(collection(db, `${base}/products`)),
    getDocsFromServer(collection(db, `${base}/dailySummary`)),
  ]);
  const stored: Record<string, DayTotals> = {};
  for (const d of summaries.docs) {
    const x = d.data();
    stored[d.id] = {
      total: Number(x.total ?? 0),
      count: Number(x.count ?? 0),
      profit: Number(x.profit ?? 0),
      byMethod: (x.byMethod as Record<string, number>) ?? {},
      voided: Number(x.voided ?? 0),
    };
  }
  return recountPlan(
    sales.docs.map((d) => toSale(d.id, d.data(), false)),
    products.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? ''), sold: Number(d.data().sold ?? 0) })),
    stored,
  );
}

/** Tulis hanya yang berbeda. Ringkasan ditimpa utuh (tanpa merge) supaya sisa kunci lama ikut hilang. */
export async function applyRecountPlan(bizId: string, plan: RecountPlan) {
  const db = getFirestore();
  const base = `businesses/${bizId}`;
  const writes: ((b: ReturnType<typeof writeBatch>) => void)[] = [
    ...plan.products.map((p) => (b: ReturnType<typeof writeBatch>) => b.update(doc(db, `${base}/products/${p.id}`), { sold: p.to })),
    ...plan.days.map((d) => (b: ReturnType<typeof writeBatch>) => b.set(doc(db, `${base}/dailySummary/${d.day}`), d.to)),
  ];
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    writes.slice(i, i + 400).forEach((w) => w(batch));
    await batch.commit();
  }
}
