import { dueState } from './notes.ts';
import { mergeLines, reverseLines, wacc, walletOf, type Journal, type Line, type MoveAct, type Wallet } from './wallets.ts';

/**
 * Piutang lain (Nuril 30 Des): uang usaha yang dipegang orang lain, bukan dari penjualan (bon ada di bon.ts).
 * Satu piutang = jurnal `lend` lalu `repay` (boleh dicicil) atau `unlend`, semuanya dengan `ref` yang sama.
 * Menukar harta dengan harta: untung, pendapatan, dan jumlah transaksi tidak pernah berubah.
 */
export const LOAN_ACTS: MoveAct[] = ['lend', 'repay', 'unlend'];
const isLoan = (j: Journal) => !!j.meta?.act && LOAN_ACTS.includes(j.meta.act);

/** Dibatasi rules: catatan jurnal paling panjang 200. */
export const MAX_WHY = 200;
export const MAX_WHO = 40;

const lentIn = (lines: Line[]) => lines.reduce((s, l) => (l.acc === 'lent' ? s + l.amt : s), 0);

/** Dipinjamkan: Piutang lain (D) / Dompet (K). */
export const lendLines = (walletId: string, amount: number): Line[] =>
  amount > 0 ? [{ acc: 'lent', amt: amount }, { acc: wacc(walletId), amt: -amount }] : [];

/** Dibayar kembali: Dompet (D) / Piutang lain (K). BUKAN pendapatan. */
export const repayLines = (walletId: string, amount: number): Line[] =>
  amount > 0 ? [{ acc: wacc(walletId), amt: amount }, { acc: 'lent', amt: -amount }] : [];

export type LoanStep = { id: string; at: number; act: 'lend' | 'repay'; amount: number; walletId: string };
export type Loan = {
  id: string;
  who: string;
  why: string;
  /** Waktu dicatat = saat uangnya keluar. */
  at: number;
  /** Janji kembali "yyyy-mm-dd". */
  due: string;
  amount: number;
  paid: number;
  left: number;
  /** Terbaru di atas. */
  steps: LoanStep[];
  /** Baris yang membalik semuanya, termasuk cicilan. */
  undo: Line[];
  pending: boolean;
};

/** Semua piutang yang tidak dibatalkan. Yang dibatalkan tetap terlihat di Riwayat. */
export function readLoans(journals: Journal[]): Loan[] {
  const byRef = new Map<string, Journal[]>();
  for (const j of journals) if (isLoan(j) && j.ref) byRef.set(j.ref, [...(byRef.get(j.ref) ?? []), j]);
  const out: Loan[] = [];
  for (const [id, list] of byRef) {
    const lend = list.find((j) => j.meta?.act === 'lend');
    if (!lend || list.some((j) => j.meta?.act === 'unlend')) continue;
    const amount = lentIn(lend.lines);
    const left = list.reduce((s, j) => s + lentIn(j.lines), 0);
    out.push({
      id,
      who: lend.meta?.who ?? 'Tanpa nama',
      why: lend.note,
      at: lend.at,
      due: lend.meta?.due ?? '',
      amount,
      paid: amount - left,
      left,
      steps: list
        .map((j) => ({
          id: j.id,
          at: j.at,
          act: j.meta!.act as LoanStep['act'],
          amount: Math.abs(lentIn(j.lines)),
          walletId: j.lines.map((l) => walletOf(l.acc)).find(Boolean) ?? '',
        }))
        .sort((a, b) => b.at - a.at || (b.id < a.id ? -1 : 1)),
      undo: mergeLines(reverseLines(list.flatMap((j) => j.lines))),
      pending: list.some((j) => j.pending),
    });
  }
  return out;
}

/** Belum lunas: janji paling awal di atas, jadi yang lewat janji selalu paling atas. */
export const openLoans = (loans: Loan[]) => loans.filter((l) => l.left > 0).sort((a, b) => a.due.localeCompare(b.due) || a.at - b.at);
/** Lunas: yang terakhir dilunasi di atas. */
export const paidLoans = (loans: Loan[]) => loans.filter((l) => l.left <= 0).sort((a, b) => b.steps[0].at - a.steps[0].at);

export const lateLoans = (loans: Loan[], today: string) => loans.filter((l) => l.left > 0 && dueState(l.due, today) === 'late').length;

/** Total piutang lain pada akhir hari `to`. `journals` = semua jurnal piutang. */
export const lentAt = (journals: Journal[], to: number) => journals.reduce((s, j) => (j.at < to ? s + lentIn(j.lines) : s), 0);

/** Dompet yang bisa jadi asal atau tujuan uangnya. Barang bukan uang. */
export const loanWallets = (wallets: Wallet[]) => wallets.filter((w) => w.active && w.kind !== 'goods');

export function validateLoan(l: { who: string; why: string; due: string; amount: number }, wallet: Pick<Wallet, 'name' | 'balance'> | undefined): string | null {
  if (!l.who.trim()) return 'Isi siapa yang memegang uangnya.';
  if (!(l.amount > 0)) return 'Isi jumlahnya.';
  if (!wallet) return 'Pilih uangnya dari mana.';
  if (l.amount > wallet.balance) return `Saldo ${wallet.name} tidak cukup.`;
  if (!l.due) return 'Pilih tanggal janji kembali.';
  if (!l.why.trim()) return 'Isi untuk apa uangnya.';
  return null;
}

export function validateRepay(left: number, amount: number, wallet: unknown): string | null {
  if (!wallet) return 'Pilih uangnya masuk ke mana.';
  if (!(amount > 0)) return 'Isi jumlah yang dibayar.';
  if (amount > left) return 'Jumlahnya lebih besar dari sisanya.';
  return null;
}
