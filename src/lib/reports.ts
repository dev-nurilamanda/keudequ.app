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
import type { PaymentMethod } from './sales';

export type DailySummary = {
  day: string; // yyyy-mm-dd
  total: number;
  count: number;
  profit: number;
  byMethod: Partial<Record<PaymentMethod, number>>;
};

/** Ringkasan harian terbaru (default 30 hari), terbaru dulu. */
export function useDailySummaries(bizId: string, days = 30) {
  const [rows, setRows] = useState<DailySummary[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getFirestore(), `businesses/${bizId}/dailySummary`),
          orderBy(documentId(), 'desc'),
          limit(days),
        ),
        (snap) =>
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
          ),
        () => setRows([]),
      ),
    [bizId, days],
  );
  return rows;
}

const DAY_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

/** "2026-12-17" → "Kam, 17 Des" */
export function formatDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return DAY_FMT.format(new Date(y, m - 1, d));
}

const TIME_FMT = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
export const formatTime = (ms: number) => TIME_FMT.format(new Date(ms));
