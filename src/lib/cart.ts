import type { ProductType } from './products';

/**
 * Satu baris keranjang. Modal & harga jual diisi per penjualan (desain Nuril):
 * harga pulsa/servis sering berubah, dan modal yang benar membuat untung akurat.
 */
export type CartLine = {
  productId: string;
  name: string;
  type: ProductType;
  /** Harga jual satuan. */
  price: number;
  /** Modal satuan. */
  cost: number;
  qty: number;
  /** Sumber modal produk saat dijual (mis. WeKios) — ditampilkan di detail transaksi. */
  source?: string;
};

export type Cart = CartLine[];

export type CartAction =
  | { type: 'upsert'; line: CartLine }
  | { type: 'remove'; productId: string }
  | { type: 'clear' };

/**
 * Produk yang baru ditambah dari Catat transaksi (tombol +, Nuril 21 Des) langsung masuk keranjang, jumlah 1.
 * Modal kosong → 0; bisa diubah dengan mengetuk baris keranjang.
 */
export function newProductLine(
  id: string,
  p: { name: string; type: ProductType; price: number; cost?: number; source?: string },
): CartLine {
  const line: CartLine = { productId: id, name: p.name, type: p.type, price: p.price, cost: p.cost ?? 0, qty: 1 };
  if (p.source) line.source = p.source;
  return line;
}

const clean = (l: CartLine): CartLine => ({
  ...l,
  price: Math.max(0, Math.round(l.price)),
  cost: Math.max(0, Math.round(l.cost)),
  qty: Math.max(1, Math.round(l.qty)),
});

export function cartReducer(cart: Cart, a: CartAction): Cart {
  switch (a.type) {
    case 'upsert': {
      const line = clean(a.line);
      const exists = cart.some((l) => l.productId === line.productId);
      return exists ? cart.map((l) => (l.productId === line.productId ? line : l)) : [...cart, line];
    }
    case 'remove':
      return cart.filter((l) => l.productId !== a.productId);
    case 'clear':
      return [];
  }
}

export const cartTotal = (cart: Cart) => cart.reduce((s, l) => s + l.price * l.qty, 0);
export const cartCost = (cart: Cart) => cart.reduce((s, l) => s + l.cost * l.qty, 0);
export const cartProfit = (cart: Cart) => cartTotal(cart) - cartCost(cart);
export const cartCount = (cart: Cart) => cart.reduce((s, l) => s + l.qty, 0);

/**
 * Validasi isian sheet produk. Modal boleh 0 (mis. jasa tanpa bahan),
 * tapi harus DIISI: kosong berarti lupa, dan untung jadi bohong.
 */
export function validateLine(v: { qty: number; cost: string; price: string }): string | null {
  if (!v.cost.trim() && !v.price.trim()) return 'Isi modal dan harga jualnya.';
  if (!v.cost.trim()) return 'Isi modal satuan (tulis 0 kalau tanpa modal).';
  if (!v.price.trim()) return 'Isi harga jual satuan.';
  if (v.qty < 1) return 'Jumlah minimal 1.';
  return null;
}

/** Kembalian; null bila uang kurang. */
export function changeDue(total: number, paid: number) {
  return paid >= total ? paid - total : null;
}

/** Tombol cepat uang diterima: uang pas + pecahan wajar di atas total. */
export function quickCash(total: number) {
  const notes = [5_000, 10_000, 20_000, 50_000, 100_000];
  const out = new Set<number>([total]);
  for (const n of notes) {
    const v = Math.ceil(total / n) * n;
    if (v > total) out.add(v);
    if (out.size >= 4) break;
  }
  if (out.size < 4) out.add(Math.ceil((total + 1) / 100_000) * 100_000);
  return [...out].sort((a, b) => a - b).slice(0, 4);
}
