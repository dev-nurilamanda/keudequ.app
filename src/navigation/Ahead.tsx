import { memo, useEffect, useState } from 'react';
import { dayRange } from '../lib/day';
import { warm } from '../lib/live';
import { salesIn } from '../lib/sales';
import { monthJournalSource, useExpenseJournal, useJournalSince, useLoanJournals, useOwnerJournal, walletJournalSource } from '../lib/walletStore';
import type { Wallet } from '../lib/wallets';

type Props = { bizId: string; isOwner: boolean; today: string; wallets: Wallet[] };

/**
 * Menyiapkan isi halaman sebelum dibuka (build #124), sesudah Penjualan tampil supaya tidak memperlambat pembukaan:
 *  - data kecil yang sering dipakai tetap didengarkan;
 *  - data sebulan dan mutasi dompet diambil dari salinan di HP saja, tidak membaca server.
 */
export function Ahead(props: Props) {
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return go ? <Keep bizId={props.bizId} isOwner={props.isOwner} today={props.today} ids={props.wallets.filter((w) => w.active).map((w) => w.id).join()} /> : null;
}

const Keep = memo(function Keep({ bizId, isOwner, today, ids }: Omit<Props, 'wallets'> & { ids: string }) {
  useJournalSince(bizId, dayRange(today).from);
  useExpenseJournal(bizId, true);
  useLoanJournals(bizId, isOwner);
  useOwnerJournal(bizId, isOwner);
  useEffect(() => {
    let alive = true;
    (async () => {
      const month = today.slice(0, 7);
      // Satu per satu, supaya tidak berebut dengan layar yang sedang dipakai.
      const jobs = [() => warm(salesIn(bizId, month)), () => warm(monthJournalSource(bizId, month)), ...ids.split(',').filter(Boolean).map((id) => () => warm(walletJournalSource(bizId, id)))];
      for (const job of jobs) {
        if (!alive) return;
        await job().catch(() => undefined); // gagal = dimuat biasa saat halamannya dibuka
      }
    })();
    return () => {
      alive = false;
    };
  }, [bizId, today, ids]);
  return null;
});
