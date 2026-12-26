import { usesProvider } from './categories.ts';
import { topSellers } from './ledger.ts';
import { findPlatform, platformKey } from './platforms.ts';

type Searchable = { name: string; category: string; source?: string; provider?: string };

const norm = (s: string) => s.toLocaleLowerCase('id').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

/**
 * Saring produk: setiap kata di pencarian harus muncul di nama, kategori, sumber, atau provider
 * (mis. "redmi temp" cocok dengan "Tempered glass Redmi Note 13").
 */
export function filterProducts<T extends Searchable>(items: T[], q: string, category: string | null): T[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return items.filter((p) => {
    if (category && p.category !== category) return false;
    if (words.length === 0) return true;
    const hay = norm(`${p.name} ${p.category} ${p.source ?? ''} ${p.provider ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Filter Catat transaksi (Nuril 27 Des). null = Semua. */
export type ProductFilter = { category: string | null; provider: string | null; source: string | null };
export const NO_FILTER: ProductFilter = { category: null, provider: null, source: null };

const same = (a: string | undefined, b: string) => !!a?.trim() && platformKey(a) === platformKey(b);

export const matchFilter = (p: Searchable, f: ProductFilter) =>
  (!f.category || p.category === f.category) && (!f.provider || same(p.provider, f.provider)) && (!f.source || same(p.source, f.source));

/** Nama unik urut abjad; "Dana" dan "DANA" satu pilihan. */
function names(values: (string | undefined)[]) {
  const m = new Map<string, string>();
  for (const v of values) if (v?.trim() && !m.has(platformKey(v))) m.set(platformKey(v), findPlatform(v)?.name ?? v.trim());
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'id'));
}

/**
 * Pilihan yang punya produk saja. Provider hanya untuk kategori yang memakainya, sama dengan form produk.
 * Sumber modal mengikuti kategori dan provider yang dipilih.
 */
export function filterOptions(items: Searchable[], f: ProductFilter) {
  const inCat = items.filter((p) => matchFilter(p, { ...NO_FILTER, category: f.category }));
  return {
    provider: f.category && usesProvider(f.category) ? names(inCat.map((p) => p.provider)) : [],
    source: names(inCat.filter((p) => matchFilter(p, { ...f, source: null })).map((p) => p.source)),
  };
}

/** Lepas pilihan yang tidak lagi punya produk: kategori diganti, atau produk terakhirnya dimatikan. */
export function fixFilter(items: Searchable[], f: ProductFilter): ProductFilter {
  const category = f.category && items.some((p) => p.category === f.category) ? f.category : null;
  const provider = f.provider && filterOptions(items, { ...f, category }).provider.includes(f.provider) ? f.provider : null;
  const source = f.source && filterOptions(items, { category, provider, source: null }).source.includes(f.source) ? f.source : null;
  return { category, provider, source };
}

/** Kategori yang benar-benar dipakai, urut sesuai daftar acuan lalu abjad. */
export function usedCategories(items: Searchable[], order: readonly string[]) {
  const used = [...new Set(items.map((p) => p.category))];
  return used.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.localeCompare(b, 'id');
  });
}

/**
 * Bagian daftar di Catat transaksi.
 * Tanpa cari & filter: "Paling sering laku" (maks 5) lalu sisanya. Dengan filter:
 * satu bagian "<Kategori> · N produk", terlaris dulu. Dengan cari saja: "Hasil pencarian".
 */
export function pickSections<T extends Searchable & { id: string; sold?: number }>(list: T[], q: string, filter: ProductFilter) {
  const filtered = !!(filter.category || filter.provider || filter.source);
  if (q.trim() || filtered) {
    const found = filterProducts(list, q, null).filter((p) => matchFilter(p, filter));
    if (filtered) found.sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0) || a.name.localeCompare(b.name, 'id', { numeric: true }));
    if (!found.length) return [];
    return [{ title: filtered ? `${filter.category ? `${filter.category} · ` : ''}${found.length} produk` : 'Hasil pencarian', data: found }];
  }
  const top = topSellers(list, 5);
  const ids = new Set(top.map((p) => p.id));
  const rest = list.filter((p) => !ids.has(p.id));
  return [
    ...(top.length ? [{ title: 'Paling sering laku', data: top }] : []),
    ...(rest.length ? [{ title: top.length ? 'Produk lainnya' : 'Semua produk', data: rest }] : []),
  ];
}
