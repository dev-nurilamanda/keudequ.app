import {
  collection,
  doc,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { cartProfit, cartTotal, type Cart } from './cart';
import { methodKey, saleTitle, type Payment, type PaymentMethod, type Sale, type SaleItem } from './ledger';
import { addJournal } from './walletStore';
import { reverseLines, saleLines, type Wallet } from './wallets';

export type { Payment, PaymentMethod, Sale, SaleItem } from './ledger';

/**
 * Pencatatan penjualan yang AMAN OFFLINE (ADR-003) dan single entry (ADR-006).
 *  - ID dibuat di perangkat; stok & ringkasan pakai increment(); tanpa runTransaction().
 *  - UI tidak menunggu commit(): saat offline promise baru selesai setelah tersinkron.
 *  - Stok hanya berkurang untuk barang fisik (ADR-007).
 *  - Salah catat → BATALKAN (ADR-008), bukan hapus: jejak tetap terlihat.
 */

export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function startOfDay(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export type RecordSaleInput = {
  businessId: string;
  cashierUid: string;
  cart: Cart;
  payment: Payment;
  /** Uang diterima (tunai); 0 = tidak diisi. */
  paid: number;
  note: string;
  /** Stok lokal saat ini, untuk menandai stok minus (ADR-004). */
  stockOf: (productId: string) => number | undefined;
  /** Produk yang dihapus tidak boleh di-update: satu update gagal = seluruh batch gagal. */
  productExists: (productId: string) => boolean;
  /** Dompet saat ini; null = belum dimuat → penjualan tidak dijurnal (Dompet tidak tersentuh). */
  wallets: Wallet[] | null;
};

export function recordSale(input: RecordSaleInput) {
  const { businessId, cashierUid, cart, payment, paid, note, stockOf, productExists, wallets } = input;
  if (cart.length === 0) throw new Error('Keranjang kosong');
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const saleRef = doc(collection(db, `${biz}/sales`));
  const total = cartTotal(cart);
  const profit = cartProfit(cart);

  const items = cart.map((l) => {
    const it: Record<string, unknown> = {
      productId: l.productId,
      name: l.name,
      type: l.type,
      price: l.price,
      cost: l.cost,
      qty: l.qty,
    };
    if (l.source) it.source = l.source;
    return it;
  });

  // ADR-004: penjualan TIDAK ditolak walau stok kurang — dicatat & ditandai.
  const negativeStock = cart
    .filter((l) => l.type === 'goods' && (stockOf(l.productId) ?? Infinity) - l.qty < 0)
    .map((l) => l.productId);

  const pay: Record<string, unknown> = { paymentMethod: payment.kind };
  if (payment.kind === 'account') {
    pay.accountId = payment.account.id;
    pay.accountName = payment.account.name;
  }
  if (payment.kind === 'debt') pay.debtor = payment.debtor.trim();

  const cashPaid = payment.kind === 'cash' && paid > 0 ? paid : total;
  const day = dayKey();
  const sale: Record<string, unknown> = {
    items,
    total,
    profit,
    ...pay,
    paid: cashPaid,
    change: Math.max(0, cashPaid - total),
    cashierUid,
    createdAt: serverTimestamp(),
    clientCreatedAt: Date.now(),
    day,
    negativeStock,
  };
  if (note.trim()) sale.note = note.trim().slice(0, 200);

  const batch = writeBatch(db);
  const lines = wallets
    ? saleLines({ total, paymentMethod: payment.kind, accountId: payment.kind === 'account' ? payment.account.id : undefined, items: cart }, wallets)
    : null;
  if (lines && lines.length >= 2) {
    sale.journal = lines;
    addJournal(batch, businessId, cashierUid, {
      kind: 'sale',
      note: saleTitle(cart),
      lines,
      ref: saleRef.id,
      at: sale.clientCreatedAt as number,
    });
  }
  batch.set(saleRef, sale);
  for (const l of cart) {
    if (!productExists(l.productId)) continue;
    const change: Record<string, unknown> = { sold: increment(l.qty) };
    if (l.type === 'goods') change.stock = increment(-l.qty);
    batch.update(doc(db, `${biz}/products/${l.productId}`), change);
  }
  const key = methodKey({ paymentMethod: payment.kind, accountId: payment.kind === 'account' ? payment.account.id : undefined });
  batch.set(
    doc(db, `${biz}/dailySummary/${day}`),
    {
      total: increment(total),
      count: increment(1),
      profit: increment(profit),
      byMethod: { [key]: increment(total) },
    },
    { merge: true },
  );

  const synced = batch.commit(); // sengaja tidak di-await oleh UI
  return { saleId: saleRef.id, total, negativeStock, synced };
}

/**
 * Batalkan / pulihkan transaksi (ADR-008). Semua efeknya dibalik dalam satu batch:
 * stok kembali, jumlah terjual & ringkasan harian dikurangi. Data penjualan tetap ada.
 */
export function setSaleVoided(
  businessId: string,
  sale: Sale,
  voided: boolean,
  uid: string,
  productExists: (productId: string) => boolean,
) {
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const sign = voided ? -1 : 1; // -1 = keluarkan dari hitungan
  const batch = writeBatch(db);
  batch.update(doc(db, `${biz}/sales/${sale.id}`), { voided, voidedAt: serverTimestamp(), voidedBy: uid });
  for (const it of sale.items) {
    if (!productExists(it.productId)) continue;
    const change: Record<string, unknown> = { sold: increment(sign * it.qty) };
    if ((it.type ?? 'goods') === 'goods') change.stock = increment(-sign * it.qty);
    batch.update(doc(db, `${biz}/products/${it.productId}`), change);
  }
  batch.set(
    doc(db, `${biz}/dailySummary/${sale.day}`),
    {
      total: increment(sign * sale.total),
      count: increment(sign),
      profit: increment(sign * sale.profit),
      byMethod: { [methodKey(sale)]: increment(sign * sale.total) },
      voided: increment(-sign), // jejak: jumlah transaksi batal hari itu
    },
    { merge: true },
  );
  // Penjualan yang dijurnal: saldo dompet ikut dibalik lewat jurnal kebalikan (jurnal lama tidak diubah).
  if (sale.journal && sale.journal.length >= 2) {
    addJournal(batch, businessId, uid, {
      kind: voided ? 'void' : 'unvoid',
      note: saleTitle(sale.items),
      lines: voided ? reverseLines(sale.journal) : sale.journal,
      ref: sale.id,
    });
  }
  return batch.commit();
}

export function toSale(id: string, d: Record<string, unknown>, pending: boolean): Sale {
  const created = Number(d.clientCreatedAt ?? 0);
  return {
    id,
    items: (d.items as SaleItem[]) ?? [],
    total: Number(d.total ?? 0),
    profit: Number(d.profit ?? 0),
    paymentMethod: (d.paymentMethod as PaymentMethod) ?? 'cash',
    accountId: d.accountId as string | undefined,
    accountName: d.accountName as string | undefined,
    debtor: d.debtor as string | undefined,
    note: d.note as string | undefined,
    paid: Number(d.paid ?? d.total ?? 0),
    change: Number(d.change ?? 0),
    clientCreatedAt: created,
    day: (d.day as string) ?? dayKey(new Date(created)),
    negativeStock: (d.negativeStock as string[]) ?? [],
    voided: d.voided === true,
    journal: Array.isArray(d.journal) ? (d.journal as Sale['journal']) : undefined,
    pending,
  };
}

/** "2026-12-17" → Date lokal 17 Des 00.00. */
export function fromDayKey(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Geser kunci hari: shiftDay("2026-12-18", -1) → "2026-12-17". */
export function shiftDay(day: string, by: number) {
  const d = fromDayKey(day);
  d.setDate(d.getDate() + by);
  return dayKey(d);
}

/**
 * Penjualan satu hari (`day` = yyyy-mm-dd), terbaru dulu, termasuk yang belum tersinkron.
 * `day` null = tidak mendengarkan apa pun. Gagal membaca → `error` diisi, BUKAN daftar kosong
 * (daftar kosong terlihat seperti "tidak ada penjualan" — salah tanpa peringatan).
 */
export function useDaySales(bizId: string, day: string | null, max = 500) {
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setSales(null);
    setError(null);
    if (!day) return;
    const from = fromDayKey(day).getTime();
    const to = fromDayKey(shiftDay(day, 1)).getTime();
    return onSnapshot(
      query(
        collection(getFirestore(), `businesses/${bizId}/sales`),
        where('clientCreatedAt', '>=', from),
        where('clientCreatedAt', '<', to),
        orderBy('clientCreatedAt', 'desc'),
        limit(max),
      ),
      { includeMetadataChanges: true },
      (snap) => {
        setError(null);
        setSales(snap.docs.map((d) => toSale(d.id, d.data(), d.metadata.hasPendingWrites)));
      },
      (e) => {
        setSales(null);
        setError(e.message);
      },
    );
  }, [bizId, day, max]);
  return { sales, error };
}
