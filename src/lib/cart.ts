import type { Product, ProductType } from './products';

/** Satu baris keranjang. Harga boleh diubah saat jual (pulsa/servis sering beda). */
export type CartLine = {
  productId: string;
  name: string;
  type: ProductType;
  price: number;
  cost?: number;
  qty: number;
};

export type Cart = CartLine[];

export type CartAction =
  | { type: 'add'; product: Product }
  | { type: 'setQty'; productId: string; qty: number }
  | { type: 'setPrice'; productId: string; price: number }
  | { type: 'remove'; productId: string }
  | { type: 'clear' };

export function cartReducer(cart: Cart, a: CartAction): Cart {
  switch (a.type) {
    case 'add': {
      const p = a.product;
      const found = cart.find((l) => l.productId === p.id);
      if (found) return cart.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l));
      return [...cart, { productId: p.id, name: p.name, type: p.type, price: p.price, cost: p.cost, qty: 1 }];
    }
    case 'setQty':
      return a.qty <= 0
        ? cart.filter((l) => l.productId !== a.productId)
        : cart.map((l) => (l.productId === a.productId ? { ...l, qty: a.qty } : l));
    case 'setPrice':
      return cart.map((l) =>
        l.productId === a.productId ? { ...l, price: Math.max(0, Math.round(a.price)) } : l,
      );
    case 'remove':
      return cart.filter((l) => l.productId !== a.productId);
    case 'clear':
      return [];
  }
}

export const cartTotal = (cart: Cart) => cart.reduce((s, l) => s + l.price * l.qty, 0);
export const cartCount = (cart: Cart) => cart.reduce((s, l) => s + l.qty, 0);

/** Laba kotor; baris tanpa harga modal tidak dihitung (bukan dianggap modal 0). */
export const cartProfit = (cart: Cart) =>
  cart.reduce((s, l) => (l.cost === undefined ? s : s + (l.price - l.cost) * l.qty), 0);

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
