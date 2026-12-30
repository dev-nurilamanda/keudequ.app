import { collection, doc, getFirestore, onSnapshot, query, where, writeBatch } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { LOAN_ACTS, lendLines, repayLines, type Loan } from './loans';
import { MAX_NOTE } from './notes';
import { addJournal, toJournal } from './walletStore';
import type { Journal, Wallet } from './wallets';

type W = Pick<Wallet, 'id' | 'name'>;
type Batch = ReturnType<typeof writeBatch>;

/** Pengingat janji kembali, dibuat bersama piutangnya. ID-nya dari ID piutang supaya bisa diselesaikan bersama. */
const noteRef = (bizId: string, loanId: string) => doc(getFirestore(), `businesses/${bizId}/reminders/piutang-${loanId}`);
const closeNote = (batch: Batch, bizId: string, loanId: string) => batch.update(noteRef(bizId, loanId), { doneAt: Date.now() });

/** Semua jurnal piutang lain (indeks bawaan). `enabled` false = tidak mendengarkan. */
export function useLoanJournals(bizId: string, enabled = true) {
  const [journals, setJournals] = useState<Journal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(getFirestore(), `businesses/${bizId}/journal`), where('meta.act', 'in', LOAN_ACTS)),
      { includeMetadataChanges: true },
      (snap) => {
        setError(null);
        setJournals(snap.docs.map((d) => toJournal(d.id, d.data(), d.metadata.hasPendingWrites)));
      },
      (e) => setError(e.message),
    );
  }, [bizId, enabled]);
  return { journals, error };
}

/** Catat piutang + pengingat janjinya, satu batch (hanya pemilik, dijaga rules). */
export function lend(bizId: string, uid: string, wallet: W, l: { who: string; amount: number; due: string; why: string }) {
  const db = getFirestore();
  const batch = writeBatch(db);
  const id = doc(collection(db, `businesses/${bizId}/journal`)).id;
  const who = l.who.trim();
  const why = l.why.trim();
  const at = Date.now();
  addJournal(batch, bizId, uid, { kind: 'move', note: why, lines: lendLines(wallet.id, l.amount), ref: id, meta: { act: 'lend', who, due: l.due, from: wallet.name }, at });
  // Tanpa jumlah: sesudah dicicil angkanya tidak lagi benar.
  batch.set(noteRef(bizId, id), { text: `Janji kembali piutang ${who}: ${why}`.slice(0, MAX_NOTE), due: l.due, at, doneAt: 0 });
  return batch.commit();
}

export function repay(bizId: string, uid: string, wallet: W, loan: Loan, amount: number) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, { kind: 'move', note: loan.why, lines: repayLines(wallet.id, amount), ref: loan.id, meta: { act: 'repay', who: loan.who, to: wallet.name } });
  if (amount >= loan.left) closeNote(batch, bizId, loan.id);
  return batch.commit();
}

/** Salah catat: jurnal balik untuk semuanya, termasuk cicilan. Jurnal lama tetap ada. */
export function cancelLoan(bizId: string, uid: string, loan: Loan) {
  const batch = writeBatch(getFirestore());
  addJournal(batch, bizId, uid, { kind: 'move', note: loan.why, lines: loan.undo, ref: loan.id, meta: { act: 'unlend', who: loan.who } });
  closeNote(batch, bizId, loan.id);
  return batch.commit();
}
