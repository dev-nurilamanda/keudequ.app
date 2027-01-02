import { getDocsFromCache, onSnapshot, type DocumentData, type Query, type QueryDocumentSnapshot } from '@react-native-firebase/firestore';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Data Firestore yang dipakai bersama (build #124): satu pembacaan untuk semua halaman yang meminta data sama.
 *  - Halaman yang dibuka lagi langsung menampilkan isi terakhir, lalu diperbarui.
 *  - Pembacaan berhenti 30 detik sesudah tidak dipakai; isinya tetap diingat selama aplikasi terbuka.
 *  - Dokumen yang tidak berubah tetap objek yang sama, jadi kartunya tidak digambar ulang.
 */
export type Source<T> = {
  key: string;
  query: () => Query;
  parse: (id: string, d: DocumentData, pending: boolean) => T;
  /** false = tanpa kabar "belum/sudah terkirim" per dokumen: jauh lebih ringan untuk data sebulan. */
  meta?: boolean;
};

export type Live<T> = {
  /** null = belum dimuat. */
  rows: T[] | null;
  error: string | null;
  /** Sudah dicocokkan dengan server (bukan hanya salinan di HP). */
  sure: boolean;
  /** Ada perubahan yang belum diterima server. */
  pending: boolean;
};

type Entry = { state: Live<unknown>; subs: Set<() => void>; stop?: () => void; timer?: ReturnType<typeof setTimeout> };

const EMPTY: Live<never> = { rows: null, error: null, sure: false, pending: false };
const LINGER = 30_000;
/** Yang diingat paling banyak segini; yang paling lama tidak dipakai dilupakan dulu. */
const KEEP = 60;
const entries = new Map<string, Entry>();

const publish = (e: Entry, state: Live<unknown>) => {
  e.state = state;
  e.subs.forEach((f) => f());
};

function forget() {
  for (const [key, e] of entries) {
    if (entries.size <= KEEP) return;
    if (!e.subs.size && !e.stop) entries.delete(key);
  }
}

function start<T>(e: Entry, src: Source<T>) {
  const meta = src.meta !== false;
  let known = new Map<string, T>();
  const next = (docs: QueryDocumentSnapshot[], changed: Set<string>, old: T[] | null) => {
    const now = new Map<string, T>();
    for (const d of docs) {
      const before = known.get(d.id);
      if (before !== undefined && !changed.has(d.id)) {
        now.set(d.id, before);
        continue;
      }
      const made = src.parse(d.id, d.data(), d.metadata.hasPendingWrites);
      // Kabar "sudah terkirim" sering tidak mengubah isinya.
      now.set(d.id, before !== undefined && JSON.stringify(before) === JSON.stringify(made) ? before : made);
    }
    known = now;
    const rows = [...now.values()];
    return old && old.length === rows.length && rows.every((r, i) => r === old[i]) ? old : rows;
  };
  e.stop = onSnapshot(
    src.query(),
    { includeMetadataChanges: meta },
    (snap) => {
      const changed = new Set(snap.docChanges({ includeMetadataChanges: meta }).map((c) => c.doc.id));
      const old = e.state as Live<T>;
      const rows = next(snap.docs, changed, old.rows);
      const sure = !snap.metadata.fromCache;
      const pending = snap.docs.some((d) => d.metadata.hasPendingWrites);
      if (rows !== old.rows || old.error || sure !== old.sure || pending !== old.pending) publish(e, { rows, error: null, sure, pending });
    },
    (err) => {
      // Pembacaan yang ditolak berhenti sendiri; dicoba lagi saat halamannya dibuka lagi.
      e.stop = undefined;
      publish(e, { ...EMPTY, error: err.message });
    },
  );
}

function subscribe<T>(src: Source<T>, notify: () => void) {
  let e = entries.get(src.key);
  if (!e) {
    e = { state: EMPTY, subs: new Set() };
  } else {
    entries.delete(src.key); // dipindah ke urutan terbaru
  }
  const mine = e;
  entries.set(src.key, mine);
  clearTimeout(mine.timer);
  mine.subs.add(notify);
  if (!mine.stop) {
    if (mine.state.error) mine.state = EMPTY;
    start(mine, src);
  }
  forget();
  return () => {
    mine.subs.delete(notify);
    if (mine.subs.size) return;
    mine.timer = setTimeout(() => {
      mine.stop?.();
      mine.stop = undefined;
      // Isinya diingat untuk dibuka lagi, tapi tidak lagi dianggap cocok dengan server.
      mine.state = { ...mine.state, sure: false, pending: false };
    }, LINGER);
  };
}

/** `src` null = tidak mendengarkan. Sumber dengan `key` sama dianggap sumber yang sama. */
export function useLive<T>(src: Source<T> | null): Live<T> {
  const key = src?.key;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` mewakili seluruh isi `src`
  const sub = useCallback((notify: () => void) => (src ? subscribe(src, notify) : () => undefined), [key]);
  return useSyncExternalStore(sub, () => (key ? ((entries.get(key)?.state as Live<T> | undefined) ?? EMPTY) : EMPTY));
}

/**
 * Siapkan isi halaman yang belum dibuka dari salinan di HP (tidak membaca server, jadi tidak memakai kuota).
 * Salinan kosong dilewati: bisa jadi datanya memang belum pernah diunduh ke HP ini.
 */
export async function warm<T>(src: Source<T>) {
  if (entries.has(src.key)) return;
  const snap = await getDocsFromCache(src.query());
  if (entries.has(src.key) || snap.empty) return;
  const rows = snap.docs.map((d: QueryDocumentSnapshot) => src.parse(d.id, d.data(), d.metadata.hasPendingWrites));
  entries.set(src.key, { state: { ...EMPTY, rows }, subs: new Set() });
  forget();
}

/** Keluar akun: semua pembacaan berhenti dan isinya dilupakan. */
export function clearLive() {
  for (const e of entries.values()) {
    clearTimeout(e.timer);
    e.stop?.();
    e.stop = undefined;
  }
  entries.clear();
}
