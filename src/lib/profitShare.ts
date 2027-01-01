import type { Bon } from './bon.ts';
import { dayKey, shiftMonth } from './day.ts';
import type { Journal } from './wallets.ts';

/**
 * Pembagian laba bersih satu bulan (Nuril 26 Des, docs/design/pembagian-laba/draf.png) — murni, mudah diuji.
 *
 * Tanam modal tidak dijurnal: untung yang tidak diambil sudah menjadi modal (laba ditahan).
 * Ambil pribadi = prive. Dana cadangan = pindah saldo: tetap harta usaha, bukan pengeluaran.
 */
export type Percents = { capital: number; personal: number; reserve: number };

export type ShareRule = Percents & {
  /** Dompet tempat dana cadangan. */
  reserveTo?: string;
  /** Batas saldo cadangan; 0 = tanpa batas. */
  cap: number;
  /** Persen baru dan bulan mulainya, terlama dulu. Persen di atas berlaku sebelum yang pertama. */
  steps?: (Percents & { from: string })[];
};

export const DEFAULT_SHARE: ShareRule = { capital: 50, personal: 30, reserve: 20, cap: 0 };

export const shareTotal = (r: Percents) => r.capital + r.personal + r.reserve;

const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

const percents = ({ capital, personal, reserve }: Record<string, unknown>): Percents | null =>
  whole(capital) && whole(personal) && whole(reserve) && capital + personal + reserve === 100 ? { capital, personal, reserve } : null;

/** Rusak, hilang, atau tidak berjumlah 100% → bawaan. */
export function readShare(v: unknown): ShareRule {
  const d = (v ?? {}) as Record<string, unknown>;
  const steps = (Array.isArray(d.steps) ? d.steps : [])
    .flatMap((x: Record<string, unknown> | null) => {
      const p = percents(x ?? {});
      return p && typeof x?.from === 'string' && /^\d{4}-\d{2}$/.test(x.from) ? [{ from: x.from, ...p }] : [];
    })
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  return {
    ...(percents(d) ?? percents(DEFAULT_SHARE)!),
    ...(typeof d.reserveTo === 'string' && d.reserveTo ? { reserveTo: d.reserveTo } : {}),
    cap: whole(d.cap) ? d.cap : 0,
    ...(steps.length ? { steps } : {}),
  };
}

/** Persen yang berlaku untuk satu bulan "yyyy-mm". */
export function percentsFor(rule: ShareRule, month: string): Percents {
  const { capital, personal, reserve } = (rule.steps ?? []).filter((s) => s.from <= month).at(-1) ?? rule;
  return { capital, personal, reserve };
}

export const samePercents = (a: Percents, b: Percents) => a.capital === b.capital && a.personal === b.personal && a.reserve === b.reserve;

/**
 * Ganti persen pada bulan `month`: mulai berlaku bulan depan (Nuril 31 Des: jatah kurang, persennya langsung
 * digeser). Bulan ini dan bulan lalu yang belum dibagi tetap memakai persen lamanya.
 */
export function changePercents(rule: ShareRule, p: Percents, month: string): ShareRule {
  const from = shiftMonth(month, 1);
  const { steps: old = [], ...base } = rule;
  const steps = old.filter((s) => s.from < from);
  const { capital, personal, reserve } = p;
  if (!samePercents(p, percentsFor(rule, month))) steps.push({ from, capital, personal, reserve });
  return steps.length ? { ...base, steps } : base;
}

/**
 * Untung satu bon yang belum berupa uang. Cicilan menutup modalnya dulu, untungnya diterima paling akhir.
 * Cashback sudah masuk dompet, jadi tidak ikut tertahan.
 * Admin terpisah sudah dibayar sendiri saat bon dibuat, jadi tidak ada untung yang ditahan.
 */
const heldProfit = ({ sale, remaining }: Bon) => (sale.trx?.adminTo ? 0 : Math.max(0, Math.min(remaining, sale.profit - (sale.trx?.cashback ?? 0))));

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

/** Pecahan terkecil yang mudah didapat dari laci (Nuril 1 Jan: uang 500 pun susah dicari). */
export const CASH_STEP = 1000;

/** Bagian yang diambil dari laci dibulatkan ke bawah supaya bisa dibayar tunai; sisanya masuk modal. Dari rekening tetap pas. */
export function roundCash(p: SharePlan, cash: { personal: boolean; reserve: boolean }): SharePlan {
  const cut = (n: number, on: boolean) => (on ? n % CASH_STEP : 0);
  const a = cut(p.personalDue, cash.personal);
  const b = cut(p.reserve, cash.reserve);
  return { ...p, personalDue: p.personalDue - a, personal: p.personal - a, reserve: p.reserve - b, capital: p.capital + a + b };
}

/** Ambil pribadi di jurnal pembagian laba; dihitung untuk bulan yang dibagi, bukan bulan uangnya diambil. */
export const sharedDrawn = (j: Pick<Journal, 'meta' | 'lines'>) =>
  j.meta?.share ? j.lines.reduce((s, l) => (l.acc === 'drawing' ? s + l.amt : s), 0) : 0;

/** Bagian ambil darurat yang memotong jatah bulan `month`, bukan bulan uangnya diambil. */
export const borrowed = (month: string, journals: Pick<Journal, 'meta'>[]) =>
  journals.reduce((s, j) => (j.meta?.next === month ? s + (j.meta.nextAmt ?? 0) : s), 0);

/** Jatah Ambil pribadi satu bulan dan sisanya. `drawn` sudah memuat darurat bulan lalu, tanpa darurat bulan ini. */
export function personalQuota(p: Percents, x: { net: number; unpaid: number; drawn: number }) {
  const { personal, personalDue, over } = sharePlan({ ...p, cap: 0 }, { ...x, reserveBalance: null });
  return { quota: over ? x.drawn - over : personal, drawn: x.drawn, left: personalDue };
}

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
