import type { ProductType } from './products';

/** Kategori bawaan untuk konter HP; pengguna boleh mengetik kategori lain. */
export const DEFAULT_CATEGORIES = [
  'Aksesoris',
  'HP',
  'Kartu Perdana',
  'Pulsa & Kuota',
  'Token Listrik',
  'Rokok',
  'Servis',
  'Lainnya',
] as const;

/** Kategori yang paling cocok saat jenis produk dipilih. */
export const DEFAULT_CATEGORY_FOR: Record<ProductType, string> = {
  goods: 'Aksesoris',
  digital: 'Pulsa & Kuota',
  service: 'Servis',
};

export const TYPE_LABEL: Record<ProductType, string> = {
  goods: 'Barang',
  digital: 'Digital',
  service: 'Jasa',
};

/** Gabungkan kategori bawaan dengan yang sudah dipakai produk, tanpa duplikat. */
export function mergeCategories(used: (string | undefined)[]) {
  const seen = new Set<string>(DEFAULT_CATEGORIES);
  const extra = used
    .filter((c): c is string => !!c && !seen.has(c))
    .filter((c, i, arr) => arr.indexOf(c) === i)
    .sort((a, b) => a.localeCompare(b, 'id'));
  return [...DEFAULT_CATEGORIES, ...extra];
}
