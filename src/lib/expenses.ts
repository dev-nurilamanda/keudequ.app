import { findPlatform } from './platforms.ts';
import { moveNote, reverseLines, wacc, walletOf, type Journal, type Line } from './wallets.ts';

/**
 * Pengeluaran / beban operasional (sewa, listrik, gaji, …).
 * Jurnal `expense`: Beban jenis X (D) / Dompet (K). Mengurangi uang di dompet DAN mengurangi
 * untung bersih — beda dengan prive (ambil pribadi) yang bukan beban.
 * Salah catat tidak dihapus: pemilik membuat jurnal balik `unexpense` (ref = jurnal asal).
 */
export type ExpenseType = { id: string; name: string };

export const EXPENSE_TYPES: ExpenseType[] = [
  { id: 'sewa', name: 'Sewa kios' },
  { id: 'listrik', name: 'Listrik' },
  { id: 'internet', name: 'Internet & pulsa toko' },
  { id: 'gaji', name: 'Gaji kasir' },
  { id: 'perlengkapan', name: 'Perlengkapan (plastik, ATK)' },
  { id: 'transport', name: 'Transport & kirim' },
  { id: 'perbaikan', name: 'Perbaikan & perawatan' },
];
export const OTHER_TYPE: ExpenseType = { id: 'lainnya', name: 'Lainnya' };
/** Biaya admin dari Pindah saldo (akun `fee`) — otomatis, tidak dicatat dua kali. */
export const FEE_TYPE: ExpenseType = { id: 'fee', name: 'Biaya admin' };
export const MAX_CUSTOM_TYPES = 12;
export const EXPENSE_KINDS = ['expense', 'unexpense', 'move'] as const;

const ID_RE = /^[a-z0-9]{1,20}$/;
const key = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase();

export const expenseAcc = (typeId: string) => `expense:${typeId}`;

/** Jenis tambahan pemilik dari dokumen usaha (data rusak diabaikan). */
export function readExpenseTypes(raw: unknown): ExpenseType[] {
  if (!Array.isArray(raw)) return [];
  const out: ExpenseType[] = [];
  for (const t of raw) {
    if (!t || typeof t !== 'object') continue;
    const { id, name } = t as Record<string, unknown>;
    if (typeof id !== 'string' || !ID_RE.test(id) || typeof name !== 'string') continue;
    const n = name.trim();
    if (!n || n.length > 30 || out.some((o) => o.id === id)) continue;
    out.push({ id, name: n });
  }
  return out.slice(0, MAX_CUSTOM_TYPES);
}

/** Pilihan jenis: bawaan, tambahan pemilik, lalu "Lainnya" paling akhir. */
export const expenseTypes = (custom: ExpenseType[]): ExpenseType[] => [...EXPENSE_TYPES, ...custom, OTHER_TYPE];

export function addExpenseType(custom: ExpenseType[], name: string, id: string): { list?: ExpenseType[]; error?: string } {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) return { error: 'Nama jenis wajib diisi.' };
  if (n.length > 30) return { error: 'Nama jenis maksimal 30 karakter.' };
  const same = expenseTypes(custom).find((t) => key(t.name) === key(n)) ?? (key(FEE_TYPE.name) === key(n) ? FEE_TYPE : undefined);
  if (same) return { error: `Jenis "${same.name}" sudah ada.` };
  if (custom.length >= MAX_CUSTOM_TYPES) return { error: `Maksimal ${MAX_CUSTOM_TYPES} jenis tambahan.` };
  return { list: [...custom, { id, name: n }] };
}

export function expenseLines(typeId: string, walletId: string, amount: number): Line[] {
  if (!(amount > 0)) return [];
  return [{ acc: expenseAcc(typeId), amt: amount }, { acc: wacc(walletId), amt: -amount }];
}

export const unexpenseLines = (j: Journal): Line[] => reverseLines(j.lines);

export function validateExpense(typeId: string | undefined, wallet: { id: string } | undefined, amount: number): string | null {
  if (!typeId) return 'Pilih jenis pengeluaran.';
  if (!wallet) return 'Pilih dompet pembayar.';
  if (!(amount > 0)) return 'Isi jumlah.';
  return null;
}

/**
 * Biaya admin itu untuk pindah apa (Nuril 23 Des: admin isi WeKios cuma tertulis "Pindah saldo").
 * Dibaca dari jurnalnya sendiri, jadi catatan lama ikut jelas. '' = jurnal lama tanpa nama dompet.
 */
export function feeSource(j: Journal): { from: string; to: string; amount: number; note: string; by: string } {
  const short = (n?: string) => (n ? (findPlatform(n)?.short ?? n) : '');
  const amount = j.lines.reduce((s, l) => s + (walletOf(l.acc) && l.amt > 0 ? l.amt : 0), 0);
  return { from: short(j.meta?.from), to: short(j.meta?.to), amount, note: moveNote(j), by: j.meta?.feeBy ?? '' };
}

export type ExpenseRow = { j: Journal; typeId: string; name: string; amount: number; walletId: string | null; voided: boolean };

/**
 * Ringkasan satu bulan ("2026-12"): total beban, per jenis (terbesar dulu), dan baris (terbaru dulu).
 * Biaya admin Pindah saldo ikut sebagai "Biaya admin". Yang dibatalkan tetap tampil sebagai jejak
 * tapi tidak dihitung.
 */
export function expenseSummary(journals: Journal[], month: string, types: ExpenseType[]) {
  const voided = new Set(journals.filter((j) => j.kind === 'unexpense' && j.ref).map((j) => j.ref as string));
  const nameOf = (id: string, j: Journal) =>
    id === FEE_TYPE.id ? FEE_TYPE.name : (types.find((t) => t.id === id)?.name ?? j.meta?.cat ?? 'Pengeluaran');
  const rows: ExpenseRow[] = [];
  for (const j of journals) {
    if (j.day.slice(0, 7) !== month) continue;
    const walletId = j.lines.map((l) => walletOf(l.acc)).find((w) => w !== null) ?? null;
    if (j.kind === 'expense') {
      const l = j.lines.find((x) => x.acc.startsWith('expense:'));
      if (!l) continue;
      const typeId = l.acc.slice('expense:'.length);
      const from = j.lines.find((x) => x.amt < 0 && walletOf(x.acc));
      rows.push({ j, typeId, name: nameOf(typeId, j), amount: l.amt, walletId: from ? walletOf(from.acc) : walletId, voided: voided.has(j.id) });
    } else if (j.kind === 'move') {
      const fee = j.lines.filter((x) => x.acc === 'fee').reduce((s, x) => s + x.amt, 0);
      if (!fee) continue;
      const from = j.lines.find((x) => x.amt < 0 && walletOf(x.acc));
      rows.push({ j, typeId: FEE_TYPE.id, name: FEE_TYPE.name, amount: fee, walletId: from ? walletOf(from.acc) : null, voided: false });
    }
  }
  rows.sort((a, b) => b.j.at - a.j.at || (b.j.id < a.j.id ? -1 : 1));
  const by = new Map<string, { id: string; name: string; amount: number }>();
  let total = 0;
  for (const r of rows) {
    if (r.voided) continue;
    total += r.amount;
    const k = r.typeId;
    const cur = by.get(k) ?? { id: k, name: r.name, amount: 0 };
    cur.amount += r.amount;
    by.set(k, cur);
  }
  const byType = [...by.values()].sort((a, b) => b.amount - a.amount);
  return { total, byType, rows };
}
