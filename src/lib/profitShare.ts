import type { Bon } from './bon.ts';
import { dayKey } from './day.ts';
import type { Journal } from './wallets.ts';

/**
 * Pembagian laba bersih satu bulan (Nuril 26 Des, docs/design/pembagian-laba/draf.png) — murni, mudah diuji.
 *
 * Tanam modal tidak dijurnal: untung yang tidak diambil sudah menjadi modal (laba ditahan).
 * Ambil pribadi = prive. Dana cadangan = pindah saldo: tetap harta usaha, bukan pengeluaran.
 */
export type ShareRule = {
  capital: number;
  personal: number;
  reserve: number;
  /** Dompet tempat dana cadangan. */
  reserveTo?: string;
  /** Batas saldo cadangan; 0 = tanpa batas. */
  cap: number;
};

export const DEFAULT_SHARE: ShareRule = { capital: 50, personal: 30, reserve: 20, cap: 0 };

export const shareTotal = (r: Pick<ShareRule, 'capital' | 'personal' | 'reserve'>) => r.capital + r.personal + r.reserve;

const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Rusak, hilang, atau tidak berjumlah 100% → bawaan. */
export function readShare(v: unknown): ShareRule {
  const d = (v ?? {}) as Record<string, unknown>;
  const { capital, personal, reserve } = d;
  const pct = whole(capital) && whole(personal) && whole(reserve) ? { capital, personal, reserve } : null;
  return {
    ...(pct && shareTotal(pct) === 100 ? pct : { capital: DEFAULT_SHARE.capital, personal: DEFAULT_SHARE.personal, reserve: DEFAULT_SHARE.reserve }),
    ...(typeof d.reserveTo === 'string' && d.reserveTo ? { reserveTo: d.reserveTo } : {}),
    cap: whole(d.cap) ? d.cap : 0,
  };
}

/**
 * Untung satu bon yang belum berupa uang. Cicilan menutup modalnya dulu, untungnya diterima paling akhir.
 * Admin terpisah sudah dibayar sendiri saat bon dibuat, jadi tidak ada untung yang ditahan.
 */
const heldProfit = ({ sale, remaining }: Bon) => (sale.trx?.adminTo ? 0 : Math.max(0, Math.min(remaining, sale.profit)));

/** Untung dari bon bulan itu yang belum dibayar. Modalnya tidak ikut: tidak pernah dihitung sebagai untung (Nuril 30 Des). */
export const unpaidIn = (month: string, bons: Bon[]) =>
  bons.reduce((s, b) => (dayKey(new Date(b.sale.clientCreatedAt)).startsWith(month) ? s + heldProfit(b) : s), 0);

export type SharePlan = {
  /** Yang dibagi = untung bersih − untung dari bon belum dibayar, paling sedikit 0. */
  base: number;
  /** Tetap di usaha. Minus = yang diambil pribadi sudah memakan modal. */
  capital: number;
  /** Jatah pribadi, atau yang sudah diambil bila lebih besar. capital + personal + reserve selalu = base. */
  personal: number;
  /** Sisa jatah pribadi yang masih boleh diambil. */
  personalDue: number;
  /** Yang sudah diambil melebihi jatah; mengurangi modal. */
  over: number;
  reserve: number;
};

/** Sisa pembulatan dan cadangan yang sudah penuh masuk modal. `reserveBalance` null = dompet cadangan belum dipilih. */
export function sharePlan(rule: ShareRule, x: { net: number; unpaid: number; drawn: number; reserveBalance: number | null }): SharePlan {
  const base = Math.max(0, x.net - x.unpaid);
  const quota = Math.floor((base * rule.personal) / 100);
  const room = rule.cap > 0 && x.reserveBalance !== null ? Math.max(0, rule.cap - x.reserveBalance) : Infinity;
  const reserve = Math.min(Math.floor((base * rule.reserve) / 100), room);
  const personal = Math.max(quota, x.drawn);
  return { base, capital: base - personal - reserve, personal, personalDue: personal - x.drawn, over: Math.max(0, x.drawn - quota), reserve };
}

/** Ambil pribadi di jurnal pembagian laba; dihitung untuk bulan yang dibagi, bukan bulan uangnya diambil. */
export const sharedDrawn = (j: Pick<Journal, 'meta' | 'lines'>) =>
  j.meta?.share ? j.lines.reduce((s, l) => (l.acc === 'drawing' ? s + l.amt : s), 0) : 0;

export type ShareDone = { at: number; personal: number; reserve: number; capital: number };

/** Pembagian yang sudah dicatat untuk satu bulan; null = belum. */
export function shareDone(month: string, journals: Journal[]): ShareDone | null {
  const mine = journals.filter((j) => j.meta?.share === month);
  if (!mine.length) return null;
  return {
    at: Math.min(...mine.map((j) => j.at)),
    personal: mine.reduce((s, j) => s + sharedDrawn(j), 0),
    reserve: mine.reduce((s, j) => (j.kind === 'move' ? s + j.lines.reduce((a, l) => a + Math.max(0, l.amt), 0) : s), 0),
    capital: mine[0].meta?.kept ?? 0,
  };
}

type Source = { id: string; name: string; balance: number };

/** Kesalahan per bagian; kosong = boleh dicatat. Dua bagian dari dompet yang sama dihitung bersama. */
export function shareErrors(p: Pick<SharePlan, 'personalDue' | 'reserve'>, from?: Source, reserveFrom?: Source, reserveTo?: Pick<Source, 'id'>) {
  const out: { personal?: string; reserve?: string } = {};
  if (p.personalDue) {
    if (!from) out.personal = 'Pilih uangnya diambil dari mana.';
    else if (p.personalDue > from.balance) out.personal = `Saldo ${from.name} tidak cukup.`;
  }
  if (p.reserve) {
    const used = reserveFrom && reserveFrom.id === from?.id ? p.personalDue : 0;
    if (!reserveFrom) out.reserve = 'Pilih uangnya dipindah dari mana.';
    else if (!reserveTo) out.reserve = 'Pilih dompet cadangannya.';
    else if (reserveTo.id === reserveFrom.id) out.reserve = 'Dompet asal dan cadangan tidak boleh sama.';
    else if (p.reserve + used > reserveFrom.balance) out.reserve = `Saldo ${reserveFrom.name} tidak cukup.`;
  }
  return out;
}
