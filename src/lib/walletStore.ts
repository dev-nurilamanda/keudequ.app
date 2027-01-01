import { dayLock, type DayLock } from './closing';
import { backAt, closeDay, dayKey, monthRange } from './day';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  getDocsFromServer,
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
import { EXPENSE_KINDS, expenseLines, unexpenseLines, type ExpenseType } from './expenses';
import { INCOME_TYPES, incomeLines, unincomeLines, type IncomeType } from './income';
import type { PaymentAccount } from './ledger';
import { nextCode, withCodes } from './accountCodes';
import { unsettleLines } from './bon';
import {
  CASH_WALLET,
  countLines,
  isBalanced,
  journalId,
  moveLines,
  openingLines,
  OWNER_KINDS,
  ownerLines,
  opensOnOwnerMoney,
  settleLines,
  type OwnerMode,
  walletDeltas,
  type Journal,
  type JournalKind,
  type Line,
  type Wallet,
  type WalletKind,
} from './wallets';

/**
 * Dompet & jurnal di Firestore. Sama seperti penjualan: aman offline (ID dibuat di HP,
 * saldo pakai increment(), UI tidak menunggu commit()).
 */

type Batch = ReturnType<typeof writeBatch>;

const rand = () => Math.random().toString(36).slice(2, 8);
const dayOf = (ms: number) => dayKey(new Date(ms));

function toWallet(id: string, d: Record<string, unknown>, pending: boolean): Wallet {
  return {
    id,
    name: String(d.name ?? ''),
    kind: (d.kind as WalletKind) ?? 'bank',
    payable: d.payable === true,
    // Dompet lama tanpa field ini: hanya Server pulsa yang otomatis jadi sumber modal.
    source: typeof d.source === 'boolean' ? d.source : d.kind === 'server',
    lowAt: typeof d.lowAt === 'number' ? d.lowAt : undefined,
    balance: Number(d.balance ?? 0),
    opened: d.opened === true,
    active: d.active !== false,
    order: Number(d.order ?? 0),
    code: typeof d.code === 'number' ? d.code : undefined,
    pending,
  };
}

/** Bahan pembukuan sebulan: semua jurnal sejak awal sampai akhir bulan itu (dibaca sekali), dan dompetnya. */
export async function loadBook(bizId: string, month: string) {
  const biz = `businesses/${bizId}`;
  const db = getFirestore();
  const [js, ws] = await Promise.all([
    getDocs(query(collection(db, `${biz}/journal`), where(documentId(), '<', journalId(monthRange(month).to, '')), orderBy(documentId()))),
    getDocs(collection(db, `${biz}/wallets`)),
  ]);
  // Salinan di HP belum tentu memuat semua jurnal lama: bukunya bisa tampak seimbang padahal saldo awalnya salah.
  if (js.metadata.fromCache || ws.metadata.fromCache) throw new Error('Pembukuan butuh internet, supaya semua jurnal lama ikut terhitung.');
  return {
    journals: js.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)),
    wallets: withCodes(ws.docs.map((d) => toWallet(d.id, d.data(), d.metadata.hasPendingWrites)).sort((a, b) => a.order - b.order)),
  };
}

/** Semua dompet, urut `order`. `empty` = server memastikan belum ada satu pun (boleh dibuatkan bawaan). */
export function useWallets(bizId: string) {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [empty, setEmpty] = useState(false);
  /** Belum punya nomor akun di server; nomornya sudah dihitung di sini, tinggal disimpan (saveCodes). */
  const [uncoded, setUncoded] = useState<Wallet[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        collection(getFirestore(), `businesses/${bizId}/wallets`),
        { includeMetadataChanges: true },
        (snap) => {
          setError(null);
          setEmpty(snap.empty && !snap.metadata.fromCache);
          const raw = snap.docs
            .map((d) => toWallet(d.id, d.data(), d.metadata.hasPendingWrites))
            .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
          const list = withCodes(raw);
          setWallets(list);
          setUncoded(snap.metadata.fromCache ? [] : list.filter((_, i) => raw[i].code === undefined));
        },
        (e) => {
          setWallets(null);
          setError(e.message);
        },
      ),
    [bizId],
  );
  return { wallets, empty, uncoded, error };
}

/** Simpan nomor akun dompet yang belum punya (hanya pemilik). Sesudah ini nomornya tetap. */
export function saveCodes(bizId: string, wallets: Wallet[]) {
  const db = getFirestore();
  const batch = writeBatch(db);
  for (const w of wallets) batch.update(doc(db, `businesses/${bizId}/wallets/${w.id}`), { code: w.code });
  return batch.commit();
}

/** Tulis satu jurnal + ubah saldo dompet yang tersentuh, di batch yang sama. */
export function addJournal(
  batch: Batch,
  bizId: string,
  uid: string,
  j: { kind: JournalKind; note: string; lines: Line[]; ref?: string; meta?: Journal['meta']; at?: number },
  /** Dompet yang saldonya sudah diisi langsung di batch ini (dompet baru) — jangan di-increment lagi. */
  skip: string[] = [],
) {
  if (!isBalanced(j.lines)) throw new Error('Jurnal tidak seimbang: debit harus sama dengan kredit.');
  const db = getFirestore();
  const at = j.at ?? Date.now();
  const deltas = walletDeltas(j.lines);
  const data: Record<string, unknown> = {
    day: dayOf(at),
    at,
    kind: j.kind,
    note: j.note.slice(0, 200),
    lines: j.lines,
    wallets: Object.keys(deltas),
    by: uid,
    createdAt: serverTimestamp(),
  };
  if (j.ref) data.ref = j.ref;
  if (j.meta) data.meta = j.meta;
  batch.set(doc(db, `businesses/${bizId}/journal/${journalId(at, rand())}`), data);
  for (const [w, amt] of Object.entries(deltas)) {
    if (skip.includes(w)) continue;
    batch.update(doc(db, `businesses/${bizId}/wallets/${w}`), { balance: increment(amt) });
  }
}

/**
 * Pertama kali: buat "Laci tunai" + satu dompet untuk tiap akun pembayaran lama (ID sama, jadi
 * ringkasan harian acc_<id> & penjualan lama tetap cocok). Saldo awal diisi pemilik kemudian.
 */
export function createDefaultWallets(bizId: string, accounts: PaymentAccount[]) {
  const db = getFirestore();
  const batch = writeBatch(db);
  const base = { payable: true, source: false, balance: 0, opened: false, active: true, createdAt: serverTimestamp() };
  batch.set(doc(db, `businesses/${bizId}/wallets/${CASH_WALLET}`), { ...base, name: 'Laci tunai', kind: 'cash', order: 0 });
  accounts.forEach((a, i) =>
    batch.set(doc(db, `businesses/${bizId}/wallets/${a.id}`), { ...base, name: a.name.trim().slice(0, 40), kind: 'bank', order: i + 1 }),
  );
  return batch.commit();
}

export type WalletInput = { name: string; kind: WalletKind; payable: boolean; source: boolean; lowAt?: number };

const clean = (w: WalletInput) => {
  // Barang tidak bisa menerima pembayaran, dan selalu jadi sumber modal barang yang laku.
  const goods = w.kind === 'goods';
  const out: Record<string, unknown> = { name: w.name.trim(), kind: w.kind, payable: !goods && w.payable, source: goods || (w.kind !== 'cash' && w.source) };
  if (w.lowAt && w.lowAt > 0) out.lowAt = w.lowAt;
  return out;
};

/** Dompet baru + jurnal saldo awal (Dompet D / Modal pemilik K) dalam satu batch. */
export function addWallet(bizId: string, uid: string, w: WalletInput, opening: number, wallets: Wallet[]) {
  const db = getFirestore();
  const ref = doc(collection(db, `businesses/${bizId}/wallets`));
  const batch = writeBatch(db);
  // Saldo langsung = saldo awal (satu dokumen ditulis sekali dalam batch), jurnalnya menyusul.
  batch.set(ref, { ...clean(w), balance: opening, opened: true, active: true, order: wallets.length, code: nextCode(w.kind, wallets), createdAt: serverTimestamp() });
  if (opening > 0)
    addJournal(batch, bizId, uid, { kind: 'opening', note: 'Saldo awal', lines: openingLines(ref.id, opening) }, [ref.id]);
  return batch.commit();
}

/**
 * Ubah dompet, semuanya dalam satu batch:
 *  - Ganti nama → produk yang sumber modalnya memakai nama lama ikut diganti (pencocokan sumber pakai nama).
 *  - Dinonaktifkan padahal saldo ≠ 0 → saldo dipindah dulu ke `moveTo` (jurnal pindah saldo), supaya
 *    Total tidak kehilangan uang yang masih nyata.
 */
export async function updateWallet(
  bizId: string,
  uid: string,
  wallet: Wallet,
  w: WalletInput & { active?: boolean },
  moveTo?: Wallet,
) {
  const db = getFirestore();
  const batch = writeBatch(db);
  const data = clean(w);
  const active = w.active ?? wallet.active;
  const change: Record<string, unknown> = {
    ...data,
    active,
    // lowAt dikosongkan = hapus field
    ...(data.lowAt === undefined && wallet.lowAt !== undefined ? { lowAt: 0 } : {}),
  };
  if (!active && wallet.balance !== 0) {
    if (!moveTo || moveTo.id === wallet.id) throw new Error('Pilih dompet tujuan untuk saldo yang tersisa.');
    const amount = Math.abs(wallet.balance);
    const [from, to] = wallet.balance > 0 ? [wallet, moveTo] : [moveTo, wallet];
    addJournal(
      batch,
      bizId,
      uid,
      {
        kind: 'move',
        note: `${wallet.name} dinonaktifkan`,
        lines: moveLines(from.id, to.id, amount),
        meta: { from: from.name, to: to.name },
      },
      [wallet.id], // saldo dompet ini diubah di update yang sama di bawah (satu tulisan)
    );
    change.balance = increment(-wallet.balance);
  }
  batch.update(doc(db, `businesses/${bizId}/wallets/${wallet.id}`), change);

  const oldKey = wallet.name.trim().toLowerCase();
  const newName = String(data.name);
  if (newName.toLowerCase() !== oldKey) {
    const products = await getDocs(collection(db, `businesses/${bizId}/products`));
    products.docs
      .filter((d) => String(d.data().source ?? '').trim().toLowerCase() === oldKey)
      .slice(0, 400) // batas batch Firestore 500 tulisan
      .forEach((d) => batch.update(d.ref, { source: newName, updatedAt: serverTimestamp() }));
  }
  return batch.commit();
}

/**
 * Hapus dompet — hanya untuk dompet salah buat: bukan Laci tunai, saldo 0, dan BELUM PERNAH punya
 * mutasi (jurnal) maupun penjualan lama. Dicek langsung ke server; tanpa sinyal ditolak.
 */
export async function deleteWallet(bizId: string, wallet: Wallet): Promise<'deleted' | 'has-history'> {
  if (wallet.kind === 'cash' || wallet.id === CASH_WALLET) throw new Error('Laci tunai tidak bisa dihapus.');
  if (wallet.balance !== 0) throw new Error('Saldonya belum Rp0.');
  const db = getFirestore();
  const [journal, sales, splits] = await Promise.all([
    getDocsFromServer(query(collection(db, `businesses/${bizId}/journal`), where('wallets', 'array-contains', wallet.id), limit(1))),
    getDocsFromServer(query(collection(db, `businesses/${bizId}/sales`), where('accountId', '==', wallet.id), limit(1))),
    getDocsFromServer(query(collection(db, `businesses/${bizId}/sales`), where('split.id', '==', wallet.id), limit(1))),
  ]);
  if (!journal.empty || !sales.empty || !splits.empty) return 'has-history';
  await deleteDoc(doc(db, `businesses/${bizId}/wallets/${wallet.id}`));
  return 'deleted';
}

/** Isi saldo awal dompet bawaan (sekali). */
export function setOpening(bizId: string, uid: string, wallet: Wallet, amount: number) {
  const db = getFirestore();
  const batch = writeBatch(db);
  // Satu tulisan ke dokumen dompet (opened + saldo sekaligus), jurnalnya melewati dompet ini.
  batch.update(doc(db, `businesses/${bizId}/wallets/${wallet.id}`), {
    opened: true,
    ...(amount > 0 ? { balance: increment(amount) } : {}),
  });
  if (amount > 0)
    addJournal(batch, bizId, uid, { kind: 'opening', note: 'Saldo awal', lines: openingLines(wallet.id, amount) }, [wallet.id]);
  return batch.commit();
}

/** Tambah modal / Ambil pribadi: satu jurnal + saldo dompet, satu batch (hanya pemilik — dijaga rules). */
export function ownerMoney(bizId: string, uid: string, wallet: Wallet, mode: OwnerMode, amount: number, note: string, urgent?: { next: string; nextAmt: number }) {
  const db = getFirestore();
  const batch = writeBatch(db);
  const fallback = mode === 'capital' ? 'Uang pribadi masuk' : 'Keperluan pribadi';
  const open = opensOnOwnerMoney(wallet, mode);
  // Satu tulisan ke dokumen dompet (opened + saldo sekaligus), seperti setOpening.
  if (open) batch.update(doc(db, `businesses/${bizId}/wallets/${wallet.id}`), { opened: true, balance: increment(amount) });
  addJournal(batch, bizId, uid, { kind: mode, note: note.trim() || fallback, lines: ownerLines(mode, wallet.id, amount), ...(urgent ? { meta: urgent } : {}) }, open ? [wallet.id] : []);
  return batch.commit();
}

/**
 * Catat pembagian laba satu bulan: ambil pribadi + pindah ke dompet cadangan, satu batch. Bagian modal tidak
 * dijurnal, hanya disebut di `kept`. Tanda `share` di jurnalnya = bulan itu sudah dibagi.
 */
export function recordShare(
  bizId: string,
  uid: string,
  s: { month: string; title: string; kept: number; personal: number; from?: Wallet; reserve: number; reserveFrom?: Wallet; reserveTo?: Wallet },
) {
  const batch = writeBatch(getFirestore());
  const at = Date.now();
  const meta = { share: s.month, kept: s.kept };
  if (s.personal && s.from) addJournal(batch, bizId, uid, { kind: 'drawing', note: s.title, lines: ownerLines('drawing', s.from.id, s.personal), meta, at });
  if (s.reserve && s.reserveFrom && s.reserveTo)
    addJournal(batch, bizId, uid, {
      kind: 'move',
      note: `${s.title}: dana cadangan`,
      lines: moveLines(s.reserveFrom.id, s.reserveTo.id, s.reserve),
      meta: { ...meta, from: s.reserveFrom.name, to: s.reserveTo.name },
      at: at + 1,
    });
  return batch.commit();
}

/** Jurnal pembagian laba satu bulan. `sure` = jawaban server, bukan hanya cache HP (HP baru bisa belum tahu). */
export const useShareJournals = (bizId: string, month: string, enabled: boolean) => useMonthTag(bizId, 'share', month, enabled);

/** Boleh menulis ke hari `day`? null = tidak ditanya. */
export function useDayLock(bizId: string, day: string | null): DayLock {
  const today = dayKey();
  const month = (day ?? today).slice(0, 7);
  const share = useShareJournals(bizId, month, day !== null && month !== today.slice(0, 7));
  return dayLock(day ?? today, today, share);
}

/** Jurnal batal & pulih satu penjualan (indeks bawaan). null = belum dimuat. */
export function useSaleToggles(bizId: string, saleId: string | null) {
  const [got, setGot] = useState<{ saleId: string; journals: Journal[] } | null>(null);
  useEffect(() => {
    if (!saleId) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where('ref', '==', saleId)),
      (snap) => setGot({ saleId, journals: snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)).filter((j) => j.kind === 'void' || j.kind === 'unvoid') }),
      () => setGot(null),
    );
  }, [bizId, saleId]);
  return got && got.saleId === saleId ? got.journals : null;
}

/** Ambil darurat bulan sebelumnya yang memotong jatah bulan ini. */
export const useBorrowed = (bizId: string, month: string, enabled: boolean) => useMonthTag(bizId, 'next', month, enabled);

function useMonthTag(bizId: string, tag: 'share' | 'next', month: string, enabled: boolean) {
  const [got, setGot] = useState<{ month: string; journals: Journal[] | null; sure: boolean; error: string | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where(`meta.${tag}`, '==', month)),
      { includeMetadataChanges: true },
      (snap) => setGot({ month, journals: snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)), sure: !snap.metadata.fromCache, error: null }),
      (e) => setGot({ month, journals: null, sure: false, error: e.message }),
    );
  }, [bizId, tag, month, enabled]);
  const mine = got && got.month === month ? got : null;
  return { journals: mine?.journals ?? null, sure: mine?.sure ?? false, error: mine?.error ?? null };
}

export function moveBalance(bizId: string, uid: string, from: Wallet, to: Wallet, amount: number, fee: number, note = '', feeBy?: string) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, {
    kind: 'move',
    note: note.trim(),
    lines: moveLines(from.id, to.id, amount, fee),
    meta: { from: from.name, to: to.name, ...(fee > 0 && feeBy ? { feeBy } : {}) },
  });
  return batch.commit();
}

type SettlePart = { saleId: string; amount: number; note: string };

/** Satu pelunasan di dalam batch yang sudah ada (Pelunasan, dan "Dibayar sekarang" saat bon dibuat). */
export function addSettlement(batch: Batch, bizId: string, uid: string, wallet: Pick<Wallet, 'id' | 'name'>, p: SettlePart, at: number) {
  addJournal(batch, bizId, uid, { kind: 'move', note: p.note, lines: settleLines(wallet.id, p.amount), ref: p.saleId, meta: { act: 'settle', to: wallet.name }, at });
}

/** Terima pelunasan (boleh sebagian): Dompet (D) / Piutang (K). Bukan pendapatan. Satu jurnal per bon, semuanya satu batch. */
export function settleBons(bizId: string, uid: string, wallet: Pick<Wallet, 'id' | 'name'>, parts: SettlePart[]) {
  const batch = writeBatch(getFirestore());
  const now = Date.now();
  // +i ms: urutan di Riwayat sama dengan urutan bon yang dipotong.
  parts.forEach((p, i) => addSettlement(batch, bizId, uid, wallet, p, now + i));
  return batch.commit();
}

/** Batalkan semua pelunasan satu bon (salah catat): jurnal balik, catatan lama tetap ada. */
export function unsettleBon(bizId: string, uid: string, saleId: string, journals: Journal[], note: string) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, { kind: 'move', note, lines: unsettleLines(journals, saleId), ref: saleId, meta: { act: 'unsettle' } });
  return batch.commit();
}

/** Bunga atau cashback yang masuk sendiri (hanya pemilik): saldo dompet naik, masuk Pendapatan lain. */
export function recordIncome(bizId: string, uid: string, wallet: Pick<Wallet, 'id' | 'name'>, type: IncomeType, amount: number) {
  const batch = writeBatch(getFirestore());
  const label = INCOME_TYPES.find((t) => t.value === type)!.label;
  addJournal(batch, bizId, uid, { kind: 'move', note: label, lines: incomeLines(type, wallet.id, amount), meta: { act: 'income', to: wallet.name } });
  return batch.commit();
}

/** Batalkan bunga/cashback yang salah catat: jurnal balik, catatan lama tetap ada. */
export function voidIncome(bizId: string, uid: string, j: Journal) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, { kind: 'move', note: j.note, lines: unincomeLines(j), ref: j.id, meta: { act: 'unincome', ...(j.meta?.to ? { to: j.meta.to } : {}) } });
  return batch.commit();
}

/**
 * Simpan hitungan fisik laci. `diff` = fisik − saldo laci di catatan saat ini juga.
 * Boleh kapan saja. Sampai jam 01.00 masih masuk hari kemarin (closeDay).
 */
export function countDrawer(bizId: string, uid: string, counted: number, diff: number) {
  const batch = writeBatch(getFirestore());
  const now = Date.now();
  const at = backAt(closeDay(new Date(now)), now);
  addJournal(batch, bizId, uid, { kind: 'move', note: 'Hitung fisik laci', lines: countLines(diff), meta: { act: 'count', counted, ...(at === now ? {} : { done: now }) }, at });
  return batch.commit();
}

/** Semua jurnal pelunasan bon (indeks bawaan). `enabled` false = tidak mendengarkan. */
export function useSettlements(bizId: string, enabled = true) {
  const [rows, setRows] = useState<Journal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where('meta.act', 'in', ['settle', 'unsettle'])),
      { includeMetadataChanges: true },
      (snap) => {
        setError(null);
        setRows(snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)));
      },
      (e) => setError(e.message),
    );
  }, [bizId, enabled]);
  return { journals: rows, error };
}

export function toJournal(id: string, d: Record<string, unknown>, pending: boolean): Journal {
  return {
    id,
    day: String(d.day ?? ''),
    at: Number(d.at ?? 0),
    kind: (d.kind as JournalKind) ?? 'sale',
    note: String(d.note ?? ''),
    ref: d.ref as string | undefined,
    lines: (d.lines as Line[]) ?? [],
    wallets: (d.wallets as string[]) ?? [],
    meta: d.meta as Journal['meta'],
    by: typeof d.by === 'string' ? d.by : undefined,
    pending,
  };
}

/**
 * Jurnal yang menyentuh satu dompet, `days` hari terakhir. Filter array-contains + rentang/urutan ID
 * (ID = waktu) dilayani indeks bawaan — tanpa indeks komposit.
 */
// Mutasi terakhir per dompet: dibuka lagi langsung tampil (tanpa putaran memuat), lalu diperbarui live.
const journalCache = new Map<string, Journal[]>();

export function useWalletJournal(bizId: string, walletId: string | null, days = 60) {
  const key = `${bizId}/${walletId}`;
  const [rows, setRows] = useState<Journal[] | null>(() => journalCache.get(key) ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setRows(journalCache.get(key) ?? null);
    setError(null);
    if (!walletId) return;
    const start = journalId(Date.now() - days * 86400000, '');
    return onSnapshot(
      query(
        collection(getFirestore(), `businesses/${bizId}/journal`),
        where('wallets', 'array-contains', walletId),
        where(documentId(), '>=', start),
        orderBy(documentId()),
      ),
      { includeMetadataChanges: true },
      (snap) => {
        const list = snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)).reverse();
        journalCache.set(key, list);
        setRows(list);
      },
      (e) => setError(e.message),
    );
  }, [bizId, walletId, days, key]);
  return { journals: rows, error };
}

/**
 * Jurnal uang pemilik (saldo awal, tambah modal, prive) — untuk akun "Uang pemilik" di Dompet.
 * Hanya filter `kind` (indeks bawaan, tanpa indeks komposit); urut di HP. Jumlahnya sedikit.
 */
export function useOwnerJournal(bizId: string, enabled: boolean) {
  const [rows, setRows] = useState<Journal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where('kind', 'in', OWNER_KINDS)),
      { includeMetadataChanges: true },
      (snap) => setRows(snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites))),
      (e) => setError(e.message),
    );
  }, [bizId, enabled]);
  return { journals: rows, error };
}

/** Rapikan nama dompet ke nama resmi (walletRenames). Hanya `name` yang berubah; jurnal lama tetap. */
export function renameWallets(bizId: string, renames: { id: string; name: string }[]) {
  if (!renames.length) return Promise.resolve();
  const db = getFirestore();
  const batch = writeBatch(db);
  for (const r of renames) batch.update(doc(db, `businesses/${bizId}/wallets/${r.id}`), { name: r.name });
  return batch.commit();
}

/** Catat pengeluaran (kasir & pemilik): Beban (D) / Dompet (K). Nama jenis ikut disimpan sebagai jejak. */
export function recordExpense(bizId: string, uid: string, type: ExpenseType, wallet: Wallet, amount: number, note: string) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, {
    kind: 'expense',
    note: note.trim(),
    lines: expenseLines(type.id, wallet.id, amount),
    meta: { cat: type.name },
  });
  return batch.commit();
}

/** Batalkan pengeluaran salah catat (pemilik): jurnal balik, uang kembali ke dompet. Jurnal asal tetap ada. */
export function voidExpense(bizId: string, uid: string, j: Journal) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, {
    kind: 'unexpense',
    note: 'Salah catat',
    lines: unexpenseLines(j),
    ref: j.id,
    meta: j.meta?.cat ? { cat: j.meta.cat } : undefined,
  });
  return batch.commit();
}

/** Jurnal pengeluaran + pindah saldo (biaya admin). */
export function useExpenseJournal(bizId: string, enabled: boolean) {
  const [rows, setRows] = useState<Journal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where('kind', 'in', [...EXPENSE_KINDS])),
      { includeMetadataChanges: true },
      (snap) => setRows(snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites))),
      (e) => setError(e.message),
    );
  }, [bizId, enabled]);
  return { journals: rows, error };
}

/**
 * Semua jurnal sejak `fromMs` (ID jurnal = waktu → rentang documentId, indeks bawaan).
 * `toMs` = batas akhir (Riwayat: satu hari saja). `fromMs` null = tidak mendengarkan.
 * Untuk rekap Laporan: pengeluaran hari itu + mutasi sesudah tutup buku (saldo akhir hari).
 */
export function useJournalSince(bizId: string, fromMs: number | null, toMs?: number) {
  const [got, setGot] = useState<{ fromMs: number; journals: Journal[] | null; error: string | null } | null>(null);
  useEffect(() => {
    if (fromMs === null) return;
    return onSnapshot(
      query(
        collection(getFirestore(), `businesses/${bizId}/journal`),
        where(documentId(), '>=', journalId(fromMs, '')),
        ...(toMs === undefined ? [] : [where(documentId(), '<', journalId(toMs, ''))]),
        orderBy(documentId()),
      ),
      { includeMetadataChanges: true },
      (snap) => setGot({ fromMs, journals: snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)), error: null }),
      (e) => setGot({ fromMs, journals: null, error: e.message }),
    );
  }, [bizId, fromMs, toMs]);
  const mine = got && got.fromMs === fromMs ? got : null;
  return { journals: mine?.journals ?? null, error: mine?.error ?? null };
}
