import { makerOf, makerText } from './categories.ts';
import type { ProductInput } from './products';

/** Isian form produk, urut dari atas ke bawah. */
export type ProductField = 'name' | 'category' | 'provider' | 'source' | 'cost' | 'price' | 'stock';

/**
 * Wajib isi sebelum simpan (Nuril 27 Des); semua yang kurang ditandai sekaligus.
 * Kosong ≠ 0: modal 0 dan stok 0 boleh, asal diketik. Tanpa ini harga jual yang lupa diisi tersimpan Rp0,
 * dan produk tanpa provider atau merek tidak ditemukan oleh filter di Catat transaksi.
 */
export function productErrors(p: ProductInput): Partial<Record<ProductField, string>> {
  const e: Partial<Record<ProductField, string>> = {};
  const long = (t: string | undefined, max: number) => (t?.trim().length ?? 0) > max;
  if (!p.name.trim()) e.name = 'Isi nama produk';
  else if (long(p.name, 80)) e.name = 'Maksimal 80 karakter';
  if (!p.category.trim()) e.category = 'Pilih kategori dulu';
  else if (long(p.category, 40)) e.category = 'Maksimal 40 karakter';
  const maker = makerOf(p.type, p.category);
  if (p.category.trim() && maker?.required && !p.provider?.trim()) e.provider = `Pilih ${makerText(maker)} dulu`;
  else if (long(p.provider, 40)) e.provider = 'Maksimal 40 karakter';
  // Jasa tanpa modal tidak punya sumber modal.
  if (!p.source?.trim() && !(p.type === 'service' && p.cost === 0)) e.source = 'Pilih sumber modal dulu';
  else if (long(p.source, 40)) e.source = 'Maksimal 40 karakter';
  if (p.cost === undefined || !Number.isFinite(p.cost) || p.cost < 0) e.cost = 'Isi modal, boleh 0';
  if (!Number.isFinite(p.price) || p.price <= 0) e.price = 'Isi harga jual';
  if (p.type === 'goods' && !Number.isFinite(p.stock ?? NaN)) e.stock = 'Isi stok, boleh 0';
  return e;
}
