import { asBooked } from './closing.ts';
import { dayKey, shiftMonth } from './day.ts';
import { EXPENSE_TYPES, FEE_TYPE, OTHER_TYPE } from './expenses.ts';
import { incomeName, isIncome } from './income.ts';
import { saleCost, type Sale } from './ledger.ts';
import { borrowed, sharedDrawn } from './profitShare.ts';
import { buildRecap } from './recap.ts';
import { walletOf, type Journal } from './wallets.ts';

/** Satu baris berbatang: "Tarik tunai 96.000". */
export type Part = { id: string; name: string; amount: number };

export type MonthReport = {
  revenue: number;
  cost: number;
  expense: number;
  drawerDiff: number;
  /** Bunga dan cashback di luar transaksi; sudah termasuk di `netProfit`. */
  income: number;
  netProfit: number;
  /** Batal/pulih penjualan bulan lain, sudah termasuk di `netProfit`. */
  lateNet: number;
  /** Ambil pribadi. Tidak mengurangi untung, tetapi dibandingkan dengannya. */
  drawn: number;
  /** Diambil bulan ini dari pembagian laba bulan lain; tidak termasuk `drawn`. */
  drawnShare: number;
  /** Bagian `drawn` yang diambil darurat dan memotong jatah bulan depan. */
  drawnNext: number;
  /** Pendapatan − HPP per sumber; jumlahnya selalu revenue − cost. */
  sources: Part[];
  /** Jumlahnya selalu `income`: "Bunga Superbank". */
  incomes: Part[];
  /** Jumlahnya selalu `expense`. */
  expenses: Part[];
  /** Hari yang ada catatannya, terbaru dulu. `count` = penjualan sah, sama dengan hitungan di tab Penjualan. */
  days: { day: string; net: number; count: number }[];
};

type MonthSale = Pick<Sale, 'id' | 'journal' | 'items' | 'total' | 'paymentMethod' | 'voided' | 'trx' | 'clientCreatedAt'>;

const BANK_FEE = { id: 'bank', name: 'Biaya bank transfer' };
const BUILTIN = [...EXPENSE_TYPES, OTHER_TYPE, FEE_TYPE];

/**
 * Laporan satu bulan "yyyy-mm" (Nuril 26 Des). Dijumlahkan dari rekap HARIAN yang sama dengan layar Hari,
 * jadi untung sebulan selalu sama dengan jumlah untung hariannya.
 */
export function monthReport(month: string, sales: MonthSale[], journals: Journal[]): MonthReport {
  const byDay = new Map<string, { sales: MonthSale[]; journals: Journal[] }>();
  const at = (day: string) => {
    let d = byDay.get(day);
    if (!d) byDay.set(day, (d = { sales: [], journals: [] }));
    return d;
  };
  const ids = new Set<string>();
  for (const s of asBooked(month, sales, journals)) {
    const day = dayKey(new Date(s.clientCreatedAt));
    if (!day.startsWith(month)) continue;
    ids.add(s.id);
    if (!s.voided) at(day).sales.push(s);
  }
  for (const j of journals) {
    if (!j.day.startsWith(month)) continue;
    // Pembatalan dari versi lama tidak menulis `of`: penjualannya tidak ada di bulan ini = penjualan bulan lain.
    const other = (j.kind === 'void' || j.kind === 'unvoid') && !j.meta?.of && j.ref && !ids.has(j.ref);
    at(j.day).journals.push(other ? { ...j, meta: { ...j.meta, of: '?' } } : j);
  }

  const r: MonthReport = { revenue: 0, cost: 0, expense: 0, drawerDiff: 0, income: 0, netProfit: 0, lateNet: 0, drawn: 0, drawnShare: 0, drawnNext: borrowed(shiftMonth(month, 1), journals.filter((j) => j.day.startsWith(month))), sources: [], incomes: [], expenses: [], days: [] };
  const src: Record<'product' | 'transfer' | 'withdraw', number> = { product: 0, transfer: 0, withdraw: 0 };
  const exp = new Map<string, Part>();
  const inc = new Map<string, Part>();
  const put = (to: Map<string, Part>, id: string, name: string, amount: number) => {
    const p = to.get(id) ?? { id, name, amount: 0 };
    p.amount += amount;
    to.set(id, p);
  };
  const spend = (id: string, name: string, amount: number) => put(exp, id, name, amount);

  for (const [day, d] of byDay) {
    const c = buildRecap(day, d.sales, d.journals, []); // saldo dompet tidak dipakai di sini
    r.revenue += c.revenue;
    r.cost += c.cost;
    r.expense += c.expense;
    r.drawerDiff += c.drawerDiff;
    r.income += c.income;
    r.netProfit += c.netProfit;
    r.lateNet += c.lateNet;
    r.drawn += c.drawn;
    if (c.count || c.expense || c.drawerDiff || c.income || c.late.length) r.days.push({ day, net: c.netProfit, count: c.count });
    for (const s of d.sales) src[s.trx?.kind ?? 'product'] += s.trx ? s.total : s.total - saleCost(s);
    for (const l of c.late) src[l.kind] += l.kind === 'product' ? l.revenue - l.cost : l.revenue;
    if (c.bankFee) spend(BANK_FEE.id, BANK_FEE.name, c.bankFee);
    for (const j of d.journals) {
      const shared = sharedDrawn(j);
      r.drawn -= shared;
      r.drawnShare += shared;
      for (const l of j.lines) {
        if (isIncome(l.acc)) put(inc, `${l.acc}/${j.lines.map((x) => walletOf(x.acc)).find(Boolean)}`, `${incomeName(l.acc)} ${j.meta?.to ?? ''}`.trim(), -l.amt);
        const id = l.acc === 'fee' ? FEE_TYPE.id : l.acc.startsWith('expense:') ? l.acc.slice('expense:'.length) : null;
        if (id) spend(id, BUILTIN.find((t) => t.id === id)?.name ?? j.meta?.cat ?? 'Pengeluaran', l.amt);
      }
    }
  }

  const sorted = (list: Part[]) => list.filter((p) => p.amount).sort((a, b) => b.amount - a.amount);
  r.sources = sorted([
    { id: 'product', name: 'Penjualan produk', amount: src.product },
    { id: 'transfer', name: 'Transfer', amount: src.transfer },
    { id: 'withdraw', name: 'Tarik tunai', amount: src.withdraw },
  ]);
  r.incomes = sorted([...inc.values()]);
  r.expenses = sorted([...exp.values()]);
  r.days.sort((a, b) => (a.day < b.day ? 1 : -1));
  return r;
}

/** Persen bulat yang jumlahnya pas 100 (sisa pembulatan ke pecahan terbesar). null bila ada yang minus: persennya menyesatkan. */
export function shares(parts: Pick<Part, 'amount'>[]): number[] | null {
  const total = parts.reduce((s, p) => s + p.amount, 0);
  if (total <= 0 || parts.some((p) => p.amount < 0)) return null;
  const exact = parts.map((p) => (p.amount / total) * 100);
  const out = exact.map(Math.floor);
  const order = exact.map((_, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1) || a - b);
  const left = 100 - out.reduce((s, n) => s + n, 0);
  for (let i = 0; i < left; i++) out[order[i]] += 1;
  return out;
}

/** Ambil pribadi dibanding untung bersih: masih di dalam untung, atau sudah memakan modal? */
export function drawnState(drawn: number, net: number): { over: boolean; amount: number; ratio: number } {
  const profit = Math.max(0, net);
  return drawn > profit ? { over: true, amount: drawn - profit, ratio: 1 } : { over: false, amount: profit - drawn, ratio: profit ? drawn / profit : 0 };
}
