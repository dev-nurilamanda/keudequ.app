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
  'Kartu Paket',
  'Voucher',
  'Case HP',
  'Tempered Glass',
  'Charger',
  'Kabel Data',
  'Earphone',
  'Power Bank',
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

/** Bukan dompet, jadi tetap ditawarkan. Aplikasi server tidak ditulis di sini: tiap pemilik memakai yang berbeda. */
export const DEFAULT_SOURCES = ['Grosir'] as const;

/**
 * Pembeda di dalam kategori, disimpan di `provider`: operator untuk pulsa & data, merek untuk barang
 * (Nuril 1 Jan: "jangan cuma berhenti di kategori saja"). Kategori boleh diketik bebas, jadi dikenali dari katanya.
 */
export type Maker = {
  id: 'provider' | 'phone' | 'accessory' | 'cigarette' | 'other';
  label: 'Provider' | 'Merek HP' | 'Merek';
  options: readonly string[];
  required: boolean;
};

export const NO_BRAND = 'Tanpa merek';

const PROVIDER: Maker = { id: 'provider', label: 'Provider', required: true, options: ['Telkomsel', 'Indosat', 'XL', 'Axis', 'Tri', 'Smartfren', 'by.U'] };
const PHONE: Maker = { id: 'phone', label: 'Merek HP', required: true, options: ['Samsung', 'Xiaomi', 'Oppo', 'Vivo', 'Realme', 'Infinix', 'Tecno', 'itel', 'iPhone', 'Semua HP'] };
const ACCESSORY: Maker = { id: 'accessory', label: 'Merek', required: true, options: ['Robot', 'Olike', 'Vivan', 'Xiaomi', 'Samsung', 'Oppo', 'Vivo', 'Realme', 'Baseus', 'Anker', NO_BRAND] };
const CIGARETTE: Maker = { id: 'cigarette', label: 'Merek', required: true, options: ['Sampoerna', 'Gudang Garam', 'Djarum', 'Marlboro', 'LA', 'Dji Sam Soe', 'Esse', 'Camel'] };
const OTHER: Maker = { id: 'other', label: 'Merek', required: false, options: [] };

const has = (...words: string[]) => new RegExp(`(^|[^a-z])(${words.join('|')})`);
/** Urutannya penting: "Kabel Data" bukan pulsa & data, "Charger HP" bukan merek HP. */
const RULES: [RegExp, Maker][] = [
  [has('aksesori', 'charg', 'cas([^a-z]|$)', 'casan', 'kabel', 'adaptor', 'kepala cas', 'headset', 'handsfree', 'earphone', 'headphone', 'tws', 'power ?bank', 'speaker', 'memor[iy]', 'flash ?disk', 'holder'), ACCESSORY],
  [has('cas[ei]', 'soft ?case', 'hard ?case', 'tempered', 'anti ?gores', 'lcd', 'hp([^a-z]|$)', 'handphone', 'smartphone'), PHONE],
  [has('rokok', 'vape'), CIGARETTE],
  [/pulsa|data|kuota|paket|perdana|voucher/, PROVIDER],
];

/** null = kategorinya tidak punya pembeda. Barang selalu punya; kategori barang yang tidak dikenal boleh dikosongkan. */
export function makerOf(type: ProductType, category: string): Maker | null {
  const c = category.toLocaleLowerCase('id');
  const m = RULES.find(([re]) => re.test(c))?.[1];
  if (type === 'goods') return m ?? OTHER;
  return m === PROVIDER ? m : null;
}

/** Label di tengah kalimat: "provider", "merek HP". */
export const makerText = (m: Maker) => m.label[0].toLowerCase() + m.label.slice(1);

type Made = { type: ProductType; category: string; provider?: string };

/** Pilihan di form: bawaan, lalu yang pernah dipakai di kelompok yang sama ("Robot" tidak muncul di Provider). */
export function makerOptions(maker: Maker, category: string, products: Made[], added: string[] = []) {
  const used = products.filter((p) => makerOf(p.type, p.category)?.id === maker.id && (maker.id !== 'other' || p.category === category));
  return mergeOptions(maker.options, [...used.map((p) => p.provider), ...added]);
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
