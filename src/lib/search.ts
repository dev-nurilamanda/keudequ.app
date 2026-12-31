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
 * Pilihan yang punya produk saja. Provider/merek baru ditanya sesudah kategorinya dipilih.
 * Sumber modal mengikuti kategori dan provider yang dipilih.
 */
export function filterOptions(items: Searchable[], f: ProductFilter) {
  const inCat = items.filter((p) => matchFilter(p, { ...NO_FILTER, category: f.category }));
  return {
    provider: f.category ? names(inCat.map((p) => p.provider)) : [],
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

/**
 * Pecah per sumber modal (Nuril 31 Des: dua sumber tercampur di satu kategori), urutannya mengikuti `items`.
 * Tanpa sumber paling bawah. null = sumbernya cuma satu, tidak perlu dipisah.
 */
export function bySource<T extends Searchable>(items: T[]): { title: string; data: T[]; bySource: true }[] | null {
  const m = new Map<string, { name: string; data: T[] }>();
  for (const p of items) {
    const raw = p.source?.trim() ?? '';
    const key = raw && platformKey(raw);
    const g = m.get(key) ?? { name: raw ? (findPlatform(raw)?.name ?? raw) : 'Tanpa sumber', data: [] };
    g.data.push(p);
    m.set(key, g);
  }
  if (m.size < 2) return null;
  return [...m]
    .sort(([a], [b]) => Number(!a) - Number(!b))
    .map(([, g]) => ({ title: `${g.name} · ${g.data.length} produk`, data: g.data, bySource: true }));
}

/** Pecah per provider atau merek (Nuril 1 Jan), urutannya mengikuti `items`; yang belum diisi paling bawah. null = cuma satu. */
export function byMaker<T extends Searchable>(items: T[], category: string): { title: string; data: T[] }[] | null {
  const m = new Map<string, { name: string; data: T[] }>();
  for (const p of items) {
    const name = p.provider?.trim() ?? '';
    const key = name.toLocaleLowerCase('id');
    const g = m.get(key) ?? { name: name || 'Lainnya', data: [] };
    g.data.push(p);
    m.set(key, g);
  }
  if (m.size < 2) return null;
  return [...m].sort(([a], [b]) => Number(!a) - Number(!b)).map(([, g]) => ({ title: `${category} · ${g.name}`, data: g.data }));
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

type Kind = 'goods' | 'digital' | 'service';

/**
 * Pertanyaan pertama di Catat transaksi (Nuril 1 Jan): voucher fisik dan paket data bernama & berharga mirip
 * pernah tertukar, jadi keduanya tidak tampil di layar yang sama.
 */
export const KINDS = [
  { type: 'digital', label: 'Produk Digital', icon: 'phone-portrait-outline' },
  { type: 'goods', label: 'Produk Fisik', icon: 'cube-outline' },
  { type: 'service', label: 'Jasa', icon: 'construct-outline' },
] as const;
export const kindOf = (type: Kind) => KINDS.find((k) => k.type === type)!;

/** Jenis yang punya produk beserta kategorinya. Kurang dari dua = tidak perlu ditanya. */
export function kindChoices<T extends Searchable & { type: Kind }>(list: T[], order: readonly string[]) {
  return KINDS.map((k) => ({ ...k, cats: usedCategories(list.filter((p) => p.type === k.type), order) })).filter((k) => k.cats.length);
}

export type PickSection<T> = { key: string; title: string; data: T[]; bySource?: boolean; /** Judulnya kategori, dengan tanda jenis di kanan. */ kind?: Kind };

/**
 * Bagian daftar di Catat transaksi dan kalkulator, terlaris dulu di tiap bagian.
 * Kategori dipilih: "<Kategori> · N produk", dipisah per sumber bila lebih dari satu, kalau tidak per merek.
 * Selain itu (Semua, cari, filter lain): per kategori lalu per provider/merek; jenis berbeda tidak pernah satu bagian.
 */
export function pickSections<T extends Searchable & { id: string; type: Kind; sold?: number }>(list: T[], q: string, filter: ProductFilter, order: readonly string[]): PickSection<T>[] {
  const found = filterProducts(list, q, null)
    .filter((p) => matchFilter(p, filter))
    .sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0) || a.name.localeCompare(b.name, 'id', { numeric: true }));
  if (!found.length) return [];
  if (filter.category) {
    const split = bySource(found) ?? byMaker(found, filter.category);
    if (split) return split.map((s) => ({ ...s, key: s.title }));
    return [{ key: filter.category, title: `${filter.category} · ${found.length} produk`, data: found }];
  }
  return kindChoices(found, order).flatMap((k) =>
    k.cats.flatMap((c) => {
      const data = found.filter((p) => p.type === k.type && p.category === c);
      return (byMaker(data, c) ?? [{ title: c, data }]).map((g) => ({ ...g, key: `${k.type}/${g.title}`, kind: k.type }));
    }),
  );
}
