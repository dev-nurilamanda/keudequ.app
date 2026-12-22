import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

/** goods = barang fisik (punya stok), digital = pulsa/kuota/token, service = jasa. */
export type ProductType = 'goods' | 'digital' | 'service';

export type Product = {
  id: string;
  name: string;
  type: ProductType;
  category: string;
  /** Harga jual (Rupiah, bulat). */
  price: number;
  /** Harga modal (Rupiah, bulat), opsional — untuk laba kotor. */
  cost?: number;
  /** Hanya untuk barang fisik. */
  stock?: number;
  unit?: string;
  /** Sumber modal / pemasok, mis. WeKios, Digipos, grosir. Opsional. */
  source?: string;
  /** Operator (Telkomsel, XL, …) untuk pulsa & data. Opsional. */
  provider?: string;
  /** false = tidak dijual lagi: hilang dari layar kasir, riwayat tetap. Data lama tanpa field ini = dijual. */
  active?: boolean;
  /** Jumlah terjual sepanjang waktu (untuk "Paling sering laku"). Diisi oleh penjualan. */
  sold?: number;
};

export type ProductInput = Omit<Product, 'id' | 'sold'>;

export const tracksStock = (p: Pick<Product, 'type'>) => p.type === 'goods';

const productsCol = (bizId: string) => collection(getFirestore(), `businesses/${bizId}/products`);

/** Data lama (sebelum ADR-007) tidak punya type/category → anggap barang. */
function normalize(id: string, d: Record<string, unknown>): Product {
  return {
    id,
    name: String(d.name ?? ''),
    type: (d.type as ProductType) ?? 'goods',
    category: (d.category as string) ?? 'Lainnya',
    price: Number(d.price ?? 0),
    cost: typeof d.cost === 'number' ? d.cost : undefined,
    stock: typeof d.stock === 'number' ? d.stock : d.type ? undefined : 0,
    unit: typeof d.unit === 'string' ? d.unit : undefined,
    source: typeof d.source === 'string' ? d.source : undefined,
    provider: typeof d.provider === 'string' ? d.provider : undefined,
    active: d.active !== false,
    sold: typeof d.sold === 'number' ? d.sold : 0,
  };
}

export function useProducts(bizId: string) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(
        query(productsCol(bizId), orderBy('name')),
        (snap) => setProducts(snap.docs.map((d) => normalize(d.id, d.data()))),
        (e) => setError(e.message),
      ),
    [bizId],
  );

  return { products, error };
}

export function validateProduct(p: ProductInput): string | null {
  if (!p.name.trim()) return 'Nama produk wajib diisi.';
  if (p.name.trim().length > 80) return 'Nama produk maksimal 80 karakter.';
  if (!p.category.trim()) return 'Pilih atau ketik kategori.';
  if (p.category.trim().length > 40) return 'Kategori maksimal 40 karakter.';
  if (!Number.isFinite(p.price) || p.price < 0) return 'Harga jual tidak valid.';
  if (p.cost !== undefined && (!Number.isFinite(p.cost) || p.cost < 0)) return 'Harga modal tidak valid.';
  if ((p.source?.trim().length ?? 0) > 40) return 'Sumber modal maksimal 40 karakter.';
  if ((p.provider?.trim().length ?? 0) > 40) return 'Provider maksimal 40 karakter.';
  if (tracksStock(p) && !Number.isFinite(p.stock ?? NaN)) return 'Isi stok dengan angka, mis. 10.';
  return null;
}

/** Bentuk dokumen yang dikirim; aturan server memvalidasi ulang. */
function toDoc(p: ProductInput) {
  const out: Record<string, unknown> = {
    name: p.name.replace(/\s+/g, ' ').trim(), // spasi ganda dirapikan
    type: p.type,
    category: p.category.trim(),
    price: Math.max(0, Math.round(p.price)),
  };
  if (p.cost !== undefined) out.cost = Math.max(0, Math.round(p.cost));
  if (p.source?.trim()) out.source = p.source.trim();
  if (p.provider?.trim()) out.provider = p.provider.trim();
  out.active = p.active !== false;
  if (tracksStock(p)) {
    out.stock = p.stock ?? 0;
    if (p.unit?.trim()) out.unit = p.unit.trim();
  }
  return out;
}

/*
 * Fungsi tulis mengembalikan Promise yang SENGAJA tidak ditunggu UI:
 * data lokal tersimpan seketika; Promise selesai saat server menerima,
 * atau gagal bila server menolak — tangkap untuk peringatan.
 */
/** ID dibuat di perangkat → aman offline, dan langsung bisa dipakai (mis. masuk keranjang). */
export function addProduct(bizId: string, p: ProductInput): { id: string; saved: Promise<void> } {
  const ref = doc(productsCol(bizId));
  return { id: ref.id, saved: setDoc(ref, { ...toDoc(p), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }) };
}

export function updateProduct(bizId: string, id: string, p: ProductInput) {
  const data = toDoc(p);
  // updateDoc tidak menghapus field yang tidak dikirim → hapus eksplisit.
  const removed: Record<string, unknown> = {};
  for (const k of ['cost', 'stock', 'unit', 'source', 'provider']) if (!(k in data)) removed[k] = deleteField();
  return updateDoc(doc(productsCol(bizId), id), { ...data, ...removed, updatedAt: serverTimestamp() });
}

export function removeProduct(bizId: string, id: string) {
  return deleteDoc(doc(productsCol(bizId), id));
}
