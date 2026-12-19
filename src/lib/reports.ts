import {
  collection,
  documentId,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  where,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { dayKey } from './sales';

export type DailySummary = {
  day: string; // yyyy-mm-dd
  total: number;
  count: number;
  profit: number;
  /** cash, debt, acc_<id>, (lama: transfer, qris) */
  byMethod: Record<string, number>;
  /** Jumlah transaksi dibatalkan hari itu (sejak build #32; data lama = 0). */
  voided: number;
};

/** Kunci hari pertama jendela `days` hari terakhir (hari ini ikut dihitung). */
export function windowStart(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  return dayKey(d);
}

/**
 * Ringkasan harian `days` hari terakhir (default 30), terbaru dulu.
 * Urutan naik + filter rentang ID memakai indeks bawaan Firestore; urutan turun pada ID
 * butuh indeks komposit (build #25: failed-precondition), jadi dibalik di HP saja.
 * Gagal membaca → `error` diisi (JANGAN dianggap "tidak ada riwayat": total jadi salah tanpa peringatan).
 */
// Ringkasan terakhir: membuka tab Laporan lagi langsung tampil, lalu diperbarui live.
const summaryCache = new Map<string, DailySummary[]>();

export function useDailySummaries(bizId: string, days = 30) {
  const key = `${bizId}/${days}`;
  const [rows, setRows] = useState<DailySummary[] | null>(() => summaryCache.get(key) ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined;
    const unsub = onSnapshot(
      query(
        collection(getFirestore(), `businesses/${bizId}/dailySummary`),
        where(documentId(), '>=', windowStart(days)),
        orderBy(documentId()),
      ),
      { includeMetadataChanges: true },
      (snap) => {
        setError(null);
        const list: DailySummary[] = [...snap.docs].reverse().map((d) => {
          const x = d.data();
          return {
            day: d.id,
            total: Number(x.total ?? 0),
            count: Number(x.count ?? 0),
            profit: Number(x.profit ?? 0),
            byMethod: (x.byMethod as DailySummary['byMethod']) ?? {},
            voided: Number(x.voided ?? 0),
          };
        });
        if (wait) clearTimeout(wait);
        if (!snap.metadata.fromCache) {
          summaryCache.set(key, list);
          setRows(list);
          return;
        }
        // Cache lokal Firestore bisa belum lengkap (mis. hanya ringkasan hari ini) → Total sempat
        // salah lalu melompat. Gabungkan dengan hasil server terakhir; bila belum ada, tunggu server
        // sebentar dan baru pakai cache bila memang offline.
        const known = summaryCache.get(key);
        if (known) {
          const byDay = new Map(known.map((r) => [r.day, r]));
          for (const r of list) byDay.set(r.day, r);
          setRows([...byDay.values()].sort((p, q) => (p.day < q.day ? 1 : -1)));
        } else {
          wait = setTimeout(() => setRows(list), 1200);
        }
      },
      (e) => {
        if (wait) clearTimeout(wait);
        setRows(null);
        setError(e.message);
      },
    );
    return () => {
      if (wait) clearTimeout(wait);
      unsub();
    };
  }, [bizId, days, key]);
  return { days: rows, error };
}

const DAY_FMT = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

/** "2026-12-17" → "Kam, 17 Des" */
export function formatDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return DAY_FMT.format(new Date(y, m - 1, d));
}

const SHORT_FMT = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });

/** "2026-11-19" → "19 Nov" */
export function formatShortDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return SHORT_FMT.format(new Date(y, m - 1, d));
}

const TIME_FMT = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
export const formatTime = (ms: number) => TIME_FMT.format(new Date(ms));
