import {
  collection,
  doc,
  getDocs,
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
import { methodKey, methodTotals, saleTitle, type Payment, type PaymentMethod, type Sale, type SaleItem, type SaleTrx, type Split } from './ledger';
import { isApart, isOwed, trxLines, trxMoney, trxTitle, type Platform, type TrxInput } from './transfer';
import { findPlatform } from './platforms';
import { addJournal, addSettlement } from './walletStore';
import { CASH_WALLET, reverseLines, saleLines, type Wallet } from './wallets';
import { backAt, dayKey, dayRange, monthRange } from './day';

export type { Payment, PaymentMethod, Sale, SaleItem } from './ledger';

/**
 * Pencatatan penjualan yang AMAN OFFLINE (ADR-003) dan single entry (ADR-006).
 *  - ID dibuat di perangkat; stok & ringkasan pakai increment(); tanpa runTransaction().
 *  - UI tidak menunggu commit(): saat offline promise baru selesai setelah tersinkron.
 *  - Stok hanya berkurang untuk barang fisik (ADR-007).
 *  - Salah catat → BATALKAN (ADR-008), bukan hapus: jejak tetap terlihat.
 */

export { dayKey, fromDayKey, shiftDay, startOfDay } from './day';

/** Bayar sebagian saat bon dibuat: pelunasan pertama, disimpan di batch yang sama dengan penjualannya. */
export type Down = { amount: number; wallet: Pick<Wallet, 'id' | 'name'> };

/** Catatan pengganti (Nuril 1 Jan): boleh masuk hari transaksi yang dibatalkan. Kosong = hari ini. */
export type Placed = { day?: string; replaces?: string };

const placed = ({ day, replaces }: Placed) => {
  const now = Date.now();
  const at = day ? backAt(day, now) : now;
  return { at, day: dayKey(new Date(at)), late: at === now ? undefined : now, extra: { ...(at === now ? {} : { recordedAt: now }), ...(replaces ? { replaces } : {}) } };
};

export type RecordSaleInput = {
  businessId: string;
  cashierUid: string;
  cart: Cart;
  payment: Payment;
  /** Uang diterima (tunai); 0 = tidak diisi. */
  paid: number;
  note: string;
  /** Diskon (rupiah) dari daftar siap pakai; 0 = tanpa diskon. Dibatasi ≤ total. */
  discount?: number;
  /** Hanya untuk utang. */
  down?: Down;
  /** Stok lokal saat ini, untuk menandai stok minus (ADR-004). */
  stockOf: (productId: string) => number | undefined;
  /** Produk yang dihapus tidak boleh di-update: satu update gagal = seluruh batch gagal. */
  productExists: (productId: string) => boolean;
  /** Dompet saat ini; null = belum dimuat → penjualan tidak dijurnal (Dompet tidak tersentuh). */
  wallets: Wallet[] | null;
} & Placed;

export function recordSale(input: RecordSaleInput) {
  const { businessId, cashierUid, cart, payment, paid, note, stockOf, productExists, wallets } = input;
  if (cart.length === 0) throw new Error('Keranjang kosong');
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const saleRef = doc(collection(db, `${biz}/sales`));
  const gross = cartTotal(cart);
  const discount = Math.max(0, Math.min(Math.round(input.discount ?? 0), gross));
  const total = gross - discount; // yang dibayar pelanggan
  const profit = cartProfit(cart) - discount;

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

  // Bayar campur: sisanya masuk satu dompet. Di luar 1..total-1 = isian salah, jangan sampai tersimpan.
  const rest = payment.kind === 'cash' ? payment.rest : undefined;
  if (rest && (rest.amount <= 0 || rest.amount >= total)) throw new Error('Pembagian bayar campur tidak cocok dengan totalnya.');
  const split: Split | undefined = rest ? { id: rest.account.id, name: rest.account.name, amount: rest.amount } : undefined;
  if (split) pay.split = split;
  const accountId = payment.kind === 'account' ? payment.account.id : undefined;

  const cashPaid = !split && payment.kind === 'cash' && paid > 0 ? paid : total;
  const { at, day, late, extra } = placed(input);
  const sale: Record<string, unknown> = {
    items,
    total,
    profit,
    ...pay,
    paid: cashPaid,
    change: Math.max(0, cashPaid - total),
    cashierUid,
    createdAt: serverTimestamp(),
    clientCreatedAt: at,
    day,
    negativeStock,
    ...extra,
  };
  if (discount) sale.discount = discount;
  if (note.trim()) sale.note = note.trim().slice(0, 200);

  const batch = writeBatch(db);
  const lines = wallets
    ? saleLines({ total, discount, paymentMethod: payment.kind, accountId, split, items: cart }, wallets)
    : null;
  if (lines && lines.length >= 2) {
    sale.journal = lines;
    addJournal(batch, businessId, cashierUid, {
      kind: 'sale',
      note: saleTitle(cart),
      lines,
      ref: saleRef.id,
      at,
      ...(late ? { meta: { done: late } } : {}),
    });
  }
  if (input.down && payment.kind === 'debt') {
    // +1 ms: di Riwayat, cicilan tampil sesudah bonnya.
    addSettlement(batch, businessId, cashierUid, input.down.wallet, { saleId: saleRef.id, amount: input.down.amount, note: `${payment.debtor.trim()} · ${saleTitle(cart)}` }, (sale.clientCreatedAt as number) + 1);
  }
  batch.set(saleRef, sale);
  for (const l of cart) {
    if (!productExists(l.productId)) continue;
    const change: Record<string, unknown> = { sold: increment(l.qty) };
    if (l.type === 'goods') change.stock = increment(-l.qty);
    batch.update(doc(db, `${biz}/products/${l.productId}`), change);
  }
  const parts = methodTotals({ paymentMethod: payment.kind, accountId, split, total });
  batch.set(
    doc(db, `${biz}/dailySummary/${day}`),
    {
      total: increment(total),
      count: increment(1),
      profit: increment(profit),
      byMethod: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, increment(v)])),
      ...(discount ? { discount: increment(discount) } : {}),
    },
    { merge: true },
  );

  const synced = batch.commit(); // sengaja tidak di-await oleh UI
  return { saleId: saleRef.id, total, negativeStock, synced };
}

export type RecordTransferInput = TrxInput & {
  businessId: string;
  cashierUid: string;
  platform: Platform;
  /** pairKey(): untuk mengingat biaya bank terakhir pasangan ini. */
  pair: string;
  /** Nama penerima / catatan (opsional). */
  note: string;
  /** Hanya untuk transfer yang diutang. */
  down?: Down;
  wallets: Wallet[];
} & Placed;

/**
 * Transfer / Tarik tunai = penjualan JASA (tampil di daftar Penjualan, bisa dibatalkan seperti biasa):
 *   total = admin + cashback (pendapatan), profit = total − biaya bank, item tunggal tanpa produk.
 * Nominal pelanggan hanya lewat jurnal (Laci tunai ↔ dompet), bukan pendapatan.
 * Satu batch: penjualan + jurnal + saldo dompet + ringkasan harian. Aman offline.
 */
export function recordTransfer(input: RecordTransferInput) {
  const { businessId, cashierUid, platform, pair, note, down, wallets, day: onDay, replaces, ...t } = input;
  const wallet = wallets.find((w) => w.id === t.walletId);
  if (!wallet) throw new Error('Dompet tidak ditemukan.');
  if (!wallets.some((w) => w.id === CASH_WALLET)) throw new Error('Laci tunai belum ada.');
  const adminWallet = isApart(t) ? wallets.find((w) => w.id === t.adminTo) : undefined;
  if (isApart(t) && !adminWallet) throw new Error('Dompet penerima admin tidak ditemukan.');
  const db = getFirestore();
  const biz = `businesses/${businessId}`;
  const saleRef = doc(collection(db, `${biz}/sales`));
  const money = trxMoney(t);
  const lines = trxLines(t);
  const title = trxTitle(t.kind, t.nominal, platform);
  const { at, day, late, extra } = placed({ day: onDay, replaces });
  const trx: SaleTrx = {
    kind: t.kind,
    nominal: t.nominal,
    admin: t.admin,
    cut: t.cut,
    ...(adminWallet ? { adminTo: adminWallet.id, adminToName: adminWallet.name } : {}),
    fee: t.fee,
    ...(money.cashback ? { cashback: money.cashback } : {}),
    ...(money.discount ? { discount: money.discount } : {}),
    walletId: wallet.id,
    walletName: wallet.name,
    platform: platform.name,
    pair,
  };
  // Cara bayar = tempat adminnya masuk (atau bon, lihat owedOf). Terpisah: dompet pilihan;
  // selain itu transfer dibayar tunai, tarik tunai lewat dompet kita.
  const adminIn = adminWallet ?? (t.kind === 'transfer' ? { id: CASH_WALLET, name: '' } : wallet);
  const pay: Record<string, unknown> =
    isOwed(t)
      ? { paymentMethod: 'debt', debtor: (t.debtor ?? '').trim() }
      : adminIn.id === CASH_WALLET ? { paymentMethod: 'cash' } : { paymentMethod: 'account', accountId: adminIn.id, accountName: adminIn.name };
  const sale: Record<string, unknown> = {
    items: [{ productId: `trx_${t.kind}`, name: title, type: 'service', price: t.admin + money.cashback, cost: t.fee, qty: 1 }],
    total: money.income,
    profit: money.profit,
    ...(money.discount ? { discount: money.discount } : {}),
    ...pay,
    paid: money.charged,
    change: 0,
    cashierUid,
    createdAt: serverTimestamp(),
    clientCreatedAt: at,
    day,
    negativeStock: [],
    trx,
    journal: lines,
    ...extra,
  };
  if (note.trim()) sale.note = note.trim().slice(0, 200);

  const batch = writeBatch(db);
  addJournal(batch, businessId, cashierUid, {
    kind: 'sale',
    note: title,
    lines,
    ref: saleRef.id,
    at,
    meta: { ...(t.kind === 'transfer' ? { trx: 'transfer', to: platform.short } : { trx: 'withdraw', from: platform.short }), ...(late ? { done: late } : {}) },
  });
  if (down && isOwed(t)) {
    addSettlement(batch, businessId, cashierUid, down.wallet, { saleId: saleRef.id, amount: down.amount, note: `${(t.debtor ?? '').trim()} · ${title}` }, at + 1);
  }
  batch.set(saleRef, sale);
  const key = methodKey({ paymentMethod: pay.paymentMethod as PaymentMethod, accountId: pay.accountId as string | undefined });
  batch.set(
    doc(db, `${biz}/dailySummary/${day}`),
    {
      total: increment(money.income),
      count: increment(1),
      profit: increment(money.profit),
      byMethod: { [key]: increment(money.income) },
      ...(money.discount ? { discount: increment(money.discount) } : {}),
    },
    { merge: true },
  );
  const synced = batch.commit(); // sengaja tidak di-await oleh UI
  return { saleId: saleRef.id, title, synced };
}

/**
 * Biaya bank terakhir untuk pasangan (jenis + dompet + platform), dari transaksi yang sudah ada.
 * Tanpa orderBy → cukup indeks bawaan; yang terbaru dipilih di HP. Tidak ada → undefined.
 */
export async function lastPairFee(bizId: string, pair: string): Promise<number | undefined> {
  const snap = await getDocs(
    query(collection(getFirestore(), `businesses/${bizId}/sales`), where('trx.pair', '==', pair), limit(30)),
  );
  let best: { at: number; fee: number } | undefined;
  snap.forEach((d) => {
    const x = d.data() as { clientCreatedAt?: number; voided?: boolean; trx?: { fee?: number } };
    if (x.voided || typeof x.trx?.fee !== 'number') return;
    const at = Number(x.clientCreatedAt ?? 0);
    if (!best || at > best.at) best = { at, fee: x.trx.fee };
  });
  return best?.fee;
}

/**
 * Batalkan / pulihkan transaksi (ADR-008). Semua efeknya dibalik dalam satu batch:
 * stok kembali, jumlah terjual & ringkasan harian dikurangi. Data penjualan tetap ada.
 * `onSaleDay` = masuk hari penjualannya (salah catat); tidak = masuk hari ini (lihat closing.ts).
 */
export function setSaleVoided(
  businessId: string,
  sale: Sale,
  voided: boolean,
  uid: string,
  productExists: (productId: string) => boolean,
  onSaleDay: boolean,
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
      byMethod: Object.fromEntries(Object.entries(methodTotals(sale)).map(([k, v]) => [k, increment(sign * v)])),
      ...(sale.discount ? { discount: increment(sign * sale.discount) } : {}),
      voided: increment(-sign), // jejak: jumlah transaksi batal hari itu
    },
    { merge: true },
  );
  // Penjualan yang dijurnal: saldo dompet ikut dibalik lewat jurnal kebalikan (jurnal lama tidak diubah).
  if (sale.journal && sale.journal.length >= 2) {
    const now = Date.now();
    const past = sale.day < dayKey(new Date(now));
    const back = past && onSaleDay;
    addJournal(batch, businessId, uid, {
      at: back ? backAt(sale.day, now) : now,
      kind: voided ? 'void' : 'unvoid',
      note: saleTitle(sale.items),
      lines: voided ? reverseLines(sale.journal) : sale.journal,
      ref: sale.id,
      meta: { of: sale.day, ...(back ? { done: now } : past ? { late: true } : {}), ...(sale.trx ? { trx: sale.trx.kind } : {}) },
    });
  }
  return batch.commit();
}

const official = (n?: string) => (n ? (findPlatform(n)?.name ?? n) : n);

export function toSale(id: string, d: Record<string, unknown>, pending: boolean): Sale {
  const created = Number(d.clientCreatedAt ?? 0);
  return {
    id,
    items: (d.items as SaleItem[]) ?? [],
    total: Number(d.total ?? 0),
    profit: Number(d.profit ?? 0),
    discount: typeof d.discount === 'number' && d.discount > 0 ? d.discount : undefined,
    paymentMethod: (d.paymentMethod as PaymentMethod) ?? 'cash',
    accountId: d.accountId as string | undefined,
    // Tampil dengan nama resmi ("Dana" lama → "DANA"); data tersimpan tidak diubah.
    accountName: official(d.accountName as string | undefined),
    split: d.split && typeof d.split === 'object' ? { ...(d.split as Split), name: official((d.split as Split).name) ?? '' } : undefined,
    debtor: d.debtor as string | undefined,
    note: d.note as string | undefined,
    paid: Number(d.paid ?? d.total ?? 0),
    change: Number(d.change ?? 0),
    clientCreatedAt: created,
    recordedAt: typeof d.recordedAt === 'number' ? d.recordedAt : undefined,
    day: (d.day as string) ?? dayKey(new Date(created)),
    negativeStock: (d.negativeStock as string[]) ?? [],
    voided: d.voided === true,
    // Belum dijawab server = waktunya masih kosong: baru saja ditekan.
    ...('voidedAt' in d ? { toggledOn: dayKey((d.voidedAt as { toDate?: () => Date } | null)?.toDate?.() ?? new Date()) } : {}),
    journal: Array.isArray(d.journal) ? (d.journal as Sale['journal']) : undefined,
    trx: d.trx && typeof d.trx === 'object' ? { ...(d.trx as SaleTrx), walletName: official((d.trx as SaleTrx).walletName) ?? '' } : undefined,
    pending,
  };
}

/**
 * Penjualan satu hari (`day` = yyyy-mm-dd), terbaru dulu, termasuk yang belum tersinkron.
 * `day` null = tidak mendengarkan apa pun. Gagal membaca → `error` diisi, BUKAN daftar kosong
 * (daftar kosong terlihat seperti "tidak ada penjualan" — salah tanpa peringatan).
 */
export function useDaySales(bizId: string, day: string | null, max = 500) {
  return useSalesIn(bizId, day, max);
}

/** Penjualan satu bulan ("yyyy-mm"). Tanpa batas jumlah: total yang terpotong diam-diam lebih buruk daripada lambat. */
export function useMonthSales(bizId: string, month: string) {
  return useSalesIn(bizId, month);
}

/** `span` = hari "yyyy-mm-dd" atau bulan "yyyy-mm". */
function useSalesIn(bizId: string, span: string | null, max?: number) {
  // Ditandai rentangnya: saat pindah hari, isi hari sebelumnya tidak sempat tampil di bawah tanggal yang baru.
  const [got, setGot] = useState<{ span: string; sales: Sale[] | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!span) return;
    const { from, to } = span.length === 7 ? monthRange(span) : dayRange(span);
    return onSnapshot(
      query(
        collection(getFirestore(), `businesses/${bizId}/sales`),
        where('clientCreatedAt', '>=', from),
        where('clientCreatedAt', '<', to),
        orderBy('clientCreatedAt', 'desc'),
        ...(max === undefined ? [] : [limit(max)]),
      ),
      { includeMetadataChanges: true },
      (snap) => setGot({ span, sales: snap.docs.map((d) => toSale(d.id, d.data(), d.metadata.hasPendingWrites)), error: null }),
      (e) => setGot({ span, sales: null, error: e.message }),
    );
  }, [bizId, span, max]);
  const mine = got && got.span === span ? got : null;
  return { sales: mine?.sales ?? null, error: mine?.error ?? null };
}

/** Semua penjualan bon (utang), kapan pun dibuat: untuk daftar piutang. Hanya filter cara bayar (indeks bawaan). */
export function useDebtSales(bizId: string) {
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(getFirestore(), `businesses/${bizId}/sales`), where('paymentMethod', '==', 'debt')),
        { includeMetadataChanges: true },
        (snap) => {
          setError(null);
          setSales(snap.docs.map((d) => toSale(d.id, d.data(), d.metadata.hasPendingWrites)));
        },
        (e) => setError(e.message),
      ),
    [bizId],
  );
  return { sales, error };
}

/** Satu penjualan, langsung dari dokumennya: pembatalan bisa menyangkut penjualan hari lain. `id` null = tidak mendengarkan. */
export function useSale(bizId: string, id: string | null) {
  const [got, setGot] = useState<{ id: string; sale: Sale | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(getFirestore(), `businesses/${bizId}/sales/${id}`),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) setGot({ id, sale: toSale(snap.id, snap.data() as Record<string, unknown>, snap.metadata.hasPendingWrites), error: null });
        else setGot({ id, sale: null, error: snap.metadata.fromCache ? 'Transaksi ini belum ada di HP. Coba lagi saat ada sinyal.' : 'Transaksi ini sudah tidak ada.' });
      },
      (e) => setGot({ id, sale: null, error: e.message }),
    );
  }, [bizId, id]);
  const mine = got && got.id === id ? got : null;
  return { sale: mine?.sale ?? null, error: mine?.error ?? null };
}
