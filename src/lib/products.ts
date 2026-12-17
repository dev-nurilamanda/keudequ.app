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

export type Product = {
  id: string;
  name: string;
  /** Harga jual dalam Rupiah, bilangan bulat. */
  price: number;
  stock: number;
  unit?: string;
};

export type ProductInput = Omit<Product, 'id'>;

const productsCol = (bizId: string) => collection(getFirestore(), `businesses/${bizId}/products`);

export function useProducts(bizId: string) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(
        query(productsCol(bizId), orderBy('name')),
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as ProductInput) }))),
        (e) => setError(e.message),
      ),
    [bizId],
  );

  return { products, error };
}

/** Bersihkan input sebelum dikirim; aturan server juga memvalidasi ulang. */
function clean(p: ProductInput) {
  const out: Record<string, unknown> = {
    name: p.name.trim(),
    price: Math.max(0, Math.round(p.price)),
    stock: p.stock,
  };
  if (p.unit?.trim()) out.unit = p.unit.trim();
  return out;
}

export function validateProduct(p: ProductInput): string | null {
  if (!p.name.trim()) return 'Nama produk wajib diisi.';
  if (p.name.trim().length > 80) return 'Nama produk maksimal 80 karakter.';
  if (!Number.isFinite(p.price) || p.price < 0) return 'Harga tidak valid.';
  if (!Number.isFinite(p.stock)) return 'Stok tidak valid.';
  return null;
}

/*
 * Semua fungsi tulis mengembalikan Promise yang SENGAJA tidak ditunggu UI:
 * data lokal langsung tersimpan; Promise selesai saat server menerima,
 * atau gagal bila server menolak (mis. aturan keamanan) — tangkap untuk peringatan.
 */
export function addProduct(bizId: string, p: ProductInput) {
  const ref = doc(productsCol(bizId)); // ID dibuat di perangkat → aman offline
  return setDoc(ref, { ...clean(p), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export function updateProduct(bizId: string, id: string, p: ProductInput) {
  const data = clean(p);
  return updateDoc(doc(productsCol(bizId), id), {
    ...data,
    // updateDoc tidak menghapus field yang tidak dikirim; satuan dikosongkan → hapus.
    ...(data.unit === undefined ? { unit: deleteField() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function removeProduct(bizId: string, id: string) {
  return deleteDoc(doc(productsCol(bizId), id));
}
