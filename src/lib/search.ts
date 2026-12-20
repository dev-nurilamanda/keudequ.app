import { topSellers } from './ledger.ts';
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
 * Tanpa cari & filter: "Paling sering laku" (maks 5) lalu sisanya. Dengan filter kategori:
 * satu bagian "<Kategori> · N produk", terlaris dulu. Dengan cari saja: "Hasil pencarian".
 */
export function pickSections<T extends Searchable & { id: string; sold?: number }>(list: T[], q: string, category: string | null) {
  if (q.trim() || category) {
    const found = filterProducts(list, q, category);
    if (category) found.sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0) || a.name.localeCompare(b.name, 'id', { numeric: true }));
    if (!found.length) return [];
    return [{ title: category ? `${category} · ${found.length} produk` : 'Hasil pencarian', data: found }];
  }
  const top = topSellers(list, 5);
  const ids = new Set(top.map((p) => p.id));
  const rest = list.filter((p) => !ids.has(p.id));
  return [
    ...(top.length ? [{ title: 'Paling sering laku', data: top }] : []),
    ...(rest.length ? [{ title: top.length ? 'Produk lainnya' : 'Semua produk', data: rest }] : []),
  ];
}
