import {
  collection,
  documentId,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

export type DailySummary = {
  day: string; // yyyy-mm-dd
  total: number;
  count: number;
  profit: number;
  /** cash, debt, acc_<id>, (lama: transfer, qris) */
  byMethod: Record<string, number>;
};

/**
 * Ringkasan harian terbaru (default 30 hari), terbaru dulu.
 * Gagal membaca → `error` diisi (JANGAN dianggap "tidak ada riwayat": total jadi salah tanpa peringatan).
 */
export function useDailySummaries(bizId: string, days = 30) {
  const [rows, setRows] = useState<DailySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getFirestore(), `businesses/${bizId}/dailySummary`),
          orderBy(documentId(), 'desc'),
          limit(days),
        ),
        (snap) => {
          setError(null);
          setRows(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                day: d.id,
                total: Number(x.total ?? 0),
                count: Number(x.count ?? 0),
                profit: Number(x.profit ?? 0),
                byMethod: (x.byMethod as DailySummary['byMethod']) ?? {},
              };
            }),
          );
        },
        (e) => {
          setRows(null);
          setError(e.message);
        },
      ),
    [bizId, days],
  );
  return { days: rows, error };
}

const DAY_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

/** "2026-12-17" → "Kam, 17 Des" */
export function formatDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return DAY_FMT.format(new Date(y, m - 1, d));
}

const TIME_FMT = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
export const formatTime = (ms: number) => TIME_FMT.format(new Date(ms));
