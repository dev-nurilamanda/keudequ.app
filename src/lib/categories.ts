/**
 * Daftar pilihan form produk & pengelompokan daftar Produk — murni, mudah diuji.
 * (desain "KeudeQu desain UX & UI aplikasi - Produk", Nuril)
 */
import type { ProductType } from './products';

/** Kategori bawaan untuk konter HP; pengguna boleh menambah kategori sendiri. */
export const DEFAULT_CATEGORIES = [
  'Pulsa',
  'Paket Data',
  'Token Listrik',
  'E-Wallet',
  'Perdana',
  'Voucher',
  'Aksesoris',
  'HP',
  'Rokok',
  'Servis',
  'Lainnya',
] as const;

/** Kategori yang paling cocok saat jenis produk dipilih. */
export const DEFAULT_CATEGORY_FOR: Record<ProductType, string> = {
  goods: 'Aksesoris',
  digital: 'Pulsa',
  service: 'Servis',
};

export const TYPE_LABEL: Record<ProductType, string> = {
  goods: 'Barang',
  digital: 'Digital',
  service: 'Jasa',
};

export const TYPE_HINT: Record<ProductType, string> = {
  goods: 'Barang fisik: stok berkurang saat terjual.',
  digital: 'Pulsa, kuota, token, saldo e-wallet: tanpa stok.',
  service: 'Servis & jasa: tanpa stok.',
};

/** Operator seluler umum di Indonesia; yang pernah dipakai ikut muncul. */
export const DEFAULT_PROVIDERS = ['Telkomsel', 'Indosat', 'XL', 'Axis', 'Tri', 'Smartfren', 'by.U'] as const;

/** Tempat membeli stok/saldo yang umum di konter; yang pernah dipakai ikut muncul. */
export const DEFAULT_SOURCES = ['WeKios', 'Digipos', 'Grosir'] as const;

/**
 * Provider hanya relevan untuk pulsa & data (keputusan Nuril). Kategori diketik bebas,
 * jadi dikenali dari kata kuncinya: "Pulsa", "Paket Data", "Kuota Internet", "Perdana", "Voucher 5 GB"…
 */
const PROVIDER_WORDS = ['pulsa', 'data', 'kuota', 'paket', 'perdana', 'voucher'];

export function usesProvider(category: string) {
  const c = category.toLocaleLowerCase('id');
  return PROVIDER_WORDS.some((w) => c.includes(w));
}

/**
 * Baris Provider tampil bila kategorinya pulsa/data — ATAU produk sudah punya provider,
 * supaya data lama tidak hilang diam-diam saat kategorinya diganti.
 */
export function showProvider(category: string, provider: string | undefined) {
  return usesProvider(category) || !!provider?.trim();
}

/** Bawaan dulu (urutannya tetap), lalu yang pernah dipakai, tanpa duplikat (huruf besar/kecil diabaikan). */
export function mergeOptions(defaults: readonly string[], used: (string | undefined)[]) {
  const seen = new Set<string>();
  // Bawaan juga bisa berisi nama yang sama (mis. dompet "Digipos" + sumber bawaan "Digipos").
  const out = defaults.filter((d) => {
    const k = d.toLocaleLowerCase('id');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const extra = used
    .map((u) => u?.trim())
    .filter((u): u is string => !!u)
    .filter((u) => {
      const k = u.toLocaleLowerCase('id');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.localeCompare(b, 'id'));
  return [...out, ...extra];
}

export const mergeCategories = (used: (string | undefined)[]) => mergeOptions(DEFAULT_CATEGORIES, used);

/** Pilihan baru yang diketik: rapikan spasi; kalau sudah ada (beda huruf besar/kecil), pakai yang ada. */
export function pickOrAdd(options: readonly string[], typed: string) {
  const t = typed.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  return options.find((o) => o.toLocaleLowerCase('id') === t.toLocaleLowerCase('id')) ?? t;
}

/** Untung per produk; null bila modal belum diisi. Negatif = rugi. */
export function marginOf(p: { price: number; cost?: number }) {
  return p.cost === undefined ? null : p.price - p.cost;
}

type Listed = { name: string; category: string; active?: boolean };

/**
 * Daftar Produk: dikelompokkan per kategori (urut daftar bawaan, lalu abjad), nama urut abjad.
 * Produk yang tidak dijual lagi dipisah ke kelompok "Tidak dijual" paling bawah.
 */
export function groupProducts<T extends Listed>(items: T[]) {
  const active = items.filter((p) => p.active !== false);
  const inactive = items.filter((p) => p.active === false);
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'id', { numeric: true });
  const order: readonly string[] = DEFAULT_CATEGORIES;
  const cats = [...new Set(active.map((p) => p.category))].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.localeCompare(b, 'id');
  });
  const groups = cats.map((c) => ({ title: c, data: active.filter((p) => p.category === c).sort(byName), inactive: false }));
  if (inactive.length) groups.push({ title: 'Tidak dijual', data: inactive.sort(byName), inactive: true });
  return groups;
}
