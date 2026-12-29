import { collection, doc, getFirestore, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { byDue, MAX_NOTE, readNote, type Note } from './notes';

const notesCol = (bizId: string) => collection(getFirestore(), `businesses/${bizId}/reminders`);

type State = { notes: Note[] | null; error: string };
const NONE: State = { notes: null, error: '' };

/**
 * Hanya pemilik yang boleh membaca (rules), jadi `enabled` false untuk kasir.
 * open = semua yang belum selesai (lencana + notifikasi); done = 20 terakhir yang selesai.
 */
export function useNotes(bizId: string, which: 'open' | 'done', enabled: boolean): State {
  const [state, setState] = useState<State>({ notes: null, error: '' });
  useEffect(() => {
    if (!enabled) return;
    const q =
      which === 'open'
        ? query(notesCol(bizId), where('doneAt', '==', 0))
        : query(notesCol(bizId), where('doneAt', '>', 0), orderBy('doneAt', 'desc'), limit(20));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.flatMap((d) => readNote(d.id, d.data()) ?? []);
        setState({ notes: which === 'open' ? list.sort(byDue) : list, error: '' });
      },
      (e) => setState({ notes: null, error: e.message }),
    );
  }, [bizId, which, enabled]);
  return enabled ? state : NONE;
}

/** Tidak di-await: saat offline, promise baru selesai setelah tersinkron. */
export function addNote(bizId: string, text: string, due: string) {
  return setDoc(doc(notesCol(bizId)), { text: text.trim().slice(0, MAX_NOTE), due, at: Date.now(), doneAt: 0 });
}

export function setNoteDone(bizId: string, id: string, done: boolean) {
  return updateDoc(doc(notesCol(bizId), id), { doneAt: done ? Date.now() : 0 });
}
