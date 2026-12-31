import { cartTotal, type Cart, type CartLine } from './cart.ts';
import { formatNumber } from './format.ts';

/**
 * Kalkulator kembalian (Nuril 31 Des): dihitung saat pelanggan di depan, dicatat setelah pelanggan pulang.
 * Tidak pernah menyentuh pembukuan. Yang masuk pembukuan hanya penjualan yang disimpan di Pembayaran.
 */
export type Calc = {
  cart: Cart;
  /** Harga yang diketik; yang terakhir sedang diisi. */
  typed: string[];
  paid: string;
  field: 'shop' | 'paid';
};
export const EMPTY_CALC: Calc = { cart: [], typed: [''], paid: '', field: 'shop' };

export type CalcKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'del' | 'clear' | '+';
export type CalcAction =
  | { type: 'key'; key: CalcKey }
  | { type: 'field'; field: Calc['field'] }
  | { type: 'pay'; value: number }
  /** Jumlah produk; 0 = batal dipilih. */
  | { type: 'qty'; line: CartLine; qty: number }
  | { type: 'reset' };

/** Hitungan yang belum dicatat sebagai penjualan. Disimpan di HP ini saja. */
export type Held = { id: string; at: number; cart: Cart; typed: number[]; paid: number; /** Hari (yyyy-mm-dd) dicatat. */ done?: string };

const amounts = (typed: string[]) => typed.map(Number).filter((n) => n > 0);
export const calcTotal = (c: Calc) => cartTotal(c.cart) + amounts(c.typed).reduce((s, n) => s + n, 0);
export const heldTotal = (h: Held) => cartTotal(h.cart) + h.typed.reduce((s, n) => s + n, 0);

const digits = (v: string, key: CalcKey) => (key === 'del' ? v.slice(0, -1) : (v + key).replace(/^0+/, '').slice(0, 9));

function press(c: Calc, key: CalcKey): Calc {
  if (c.field === 'paid') return key === '+' ? c : { ...c, paid: key === 'clear' ? '' : digits(c.paid, key) };
  if (key === 'clear') return { ...c, cart: [], typed: [''] };
  const last = c.typed.at(-1) ?? '';
  if (key === '+') return Number(last) ? { ...c, typed: [...c.typed, ''] } : c;
  if (key === 'del' && !last) {
    // Angka terakhir sudah kosong: mundur ke angka sebelumnya, lalu ke produk yang terakhir dipilih.
    if (c.typed.length > 1) return { ...c, typed: c.typed.slice(0, -1) };
    const l = c.cart.at(-1);
    return l ? setQty(c, l, l.qty - 1) : c;
  }
  return { ...c, typed: [...c.typed.slice(0, -1), digits(last, key)] };
}

function setQty(c: Calc, line: CartLine, qty: number): Calc {
  const has = c.cart.some((l) => l.productId === line.productId);
  const cart =
    qty < 1
      ? c.cart.filter((l) => l.productId !== line.productId)
      : has
        ? c.cart.map((l) => (l.productId === line.productId ? { ...l, qty } : l))
        : [...c.cart, { ...line, qty }];
  return { ...c, cart };
}

export function calcReducer(c: Calc, a: CalcAction): Calc {
  switch (a.type) {
    case 'key':
      return press(c, a.key);
    case 'field':
      return { ...c, field: a.field };
    case 'pay':
      return { ...c, paid: a.value ? String(a.value) : '', field: 'paid' };
    case 'qty':
      return { ...setQty(c, a.line, a.qty), field: 'shop' };
    case 'reset':
      return EMPTY_CALC;
  }
}

/** "2× Pulsa 5.000 + 3.000" */
export const describe = (cart: Cart, typed: number[]) =>
  [...cart.map((l) => (l.qty > 1 ? `${l.qty}× ${l.name}` : l.name)), ...typed.map((n) => formatNumber(n))].join(' + ');
export const calcText = (c: Calc) => {
  const nums = amounts(c.typed);
  return c.cart.length || nums.length > 1 ? describe(c.cart, nums) : '';
};

/** Uang yang wajar diserahkan: tiga pilihan pertama di atas belanja. */
export function payChips(total: number): number[] {
  const notes = [5_000, 10_000, 20_000, 50_000, 100_000].filter((n) => n > total);
  for (let v = (Math.floor(total / 50_000) + 1) * 50_000; notes.length < 2; v += 50_000) if (!notes.includes(v)) notes.push(v);
  return total ? notes.slice(0, 3) : [20_000, 50_000, 100_000];
}

/** Kembalian dalam pecahan, terbesar dulu. `rest` = kurang dari 500. */
export function changeNotes(amount: number): { text: string; rest: number } {
  let rest = amount;
  const out: string[] = [];
  for (const v of [100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500]) {
    const n = Math.floor(rest / v);
    if (n) out.push(n > 1 ? `${n}×${formatNumber(v)}` : formatNumber(v));
    rest -= n * v;
  }
  return { text: out.join(' · '), rest };
}

/** Selesai dihitung = uangnya cukup. Yang belum cukup tidak masuk daftar. */
export function toHeld(c: Calc, id: string, at: number): Held | null {
  const total = calcTotal(c);
  const paid = Number(c.paid || 0);
  return total > 0 && paid >= total ? { id, at, cart: c.cart, typed: amounts(c.typed), paid } : null;
}

/** Yang sudah dicatat hilang besoknya; yang belum tetap ada sampai dicatat atau dihapus. */
export const pruneHeld = (list: Held[], today: string) => list.filter((h) => !h.done || h.done >= today);
export const waiting = (list: Held[]) => list.filter((h) => !h.done).length;

/** Isi berkas. Rusak atau bentuk lain = baris itu dilewati, aplikasi tetap jalan. */
export function parseHeld(text: string): Held[] {
  try {
    const raw: unknown = JSON.parse(text);
    return Array.isArray(raw)
      ? raw.filter((h): h is Held => !!h && typeof h.id === 'string' && typeof h.at === 'number' && typeof h.paid === 'number' && Array.isArray(h.cart) && Array.isArray(h.typed))
      : [];
  } catch {
    return [];
  }
}
