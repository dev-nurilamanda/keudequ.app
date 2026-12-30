import { ACCOUNT_CODE } from './accountCodes.ts';
import { shiftMonth } from './day.ts';
import { journalRows } from './journalSheet.ts';
import type { Journal, Wallet } from './wallets.ts';
import { excelDate, type XCell, type XSheet } from './xlsx.ts';

/**
 * Pembukuan satu bulan (Nuril 30 Des): Laba Rugi, Neraca, Neraca Saldo, Jurnal dalam satu berkas Excel.
 * Sumbernya jurnal yang sama dengan tombol Salin jurnal (`journalRows`, ringkas per akun per hari); tiga lembar
 * pertama dihitung dengan rumus dari lembar Jurnal supaya bisa ditelusuri.
 */
export type BookAccount = { code: number; name: string; /** Debit positif, kredit negatif. */ open: number; debit: number; credit: number; close: number };
export type BookRow = { day: string; code: number; account: string; note: string; debit: number; credit: number };
export type Book = { month: string; /** Hari terakhir yang tercakup. */ until: string; rows: BookRow[]; accounts: BookAccount[]; revenue: number; cost: number; expense: number; net: number; assets: number; equity: number };

const RETAINED = { code: ACCOUNT_CODE.retained, name: 'Laba Ditahan' };
/** Akun tak dikenal tetap ditulis supaya buku tidak diam-diam pincang. */
const UNKNOWN_WALLET = 1999;
const UNKNOWN = 6999;
const isAsset = (c: number) => c < 2000;
const isProfit = (c: number) => c >= 4000;

const MONTH_FMT = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const monthName = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return MONTH_FMT.format(new Date(y, m - 1, 1));
};
const lastDay = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

/**
 * `journals` = SEMUA jurnal dari awal sampai akhir bulan itu (saldo awal dihitung darinya).
 * null = bulan itu tidak punya jurnal.
 */
export function buildBook(month: string, journals: Journal[], wallets: Wallet[], today: string): Book | null {
  const end = `${shiftMonth(month, 1)}-01`;
  const start = `${month}-01`;
  const byDay = new Map<string, Journal[]>();
  for (const j of journals) {
    if (j.day >= end) continue;
    const list = byDay.get(j.day);
    if (list) list.push(j);
    else byDay.set(j.day, [j]);
  }
  const acc = new Map<number, BookAccount>();
  const at = (code: number, name: string) => {
    let a = acc.get(code);
    if (!a) acc.set(code, (a = { code, name, open: 0, debit: 0, credit: 0, close: 0 }));
    return a;
  };
  const rows: BookRow[] = [];
  for (const day of [...byDay.keys()].sort()) {
    // Tanpa daftar penjualan: nama pengutang tidak ikut, karena berkas ini untuk diperlihatkan ke orang lain.
    for (const r of journalRows(day, byDay.get(day)!, wallets, [])) {
      const code = r.code === '' ? (r.account === 'Dompet terhapus' ? UNKNOWN_WALLET : UNKNOWN) : r.code;
      if (day < start) {
        // Untung bulan-bulan lalu sudah menjadi modal.
        const a = isProfit(code) ? at(RETAINED.code, RETAINED.name) : at(code, r.account);
        a.open += r.debit - r.credit;
      } else {
        const a = at(code, r.account);
        a.debit += r.debit;
        a.credit += r.credit;
        rows.push({ day, code, account: r.account, note: r.note.replace(/ per Tanggal \S+$/, ''), debit: r.debit, credit: r.credit });
      }
    }
  }
  if (!rows.length) return null;
  const accounts = [...acc.values()].sort((a, b) => a.code - b.code);
  for (const a of accounts) a.close = a.open + a.debit - a.credit;
  const sum = (ok: (c: number) => boolean) => accounts.reduce((s, a) => (ok(a.code) ? s + a.close : s), 0);
  const revenue = -sum((c) => c >= 4000 && c < 5000);
  const cost = sum((c) => c >= 5000 && c < 6000);
  const expense = sum((c) => c >= 6000);
  const last = lastDay(month);
  return { month, until: today < last ? today : last, rows, accounts, revenue, cost, expense, net: revenue - cost - expense, assets: sum(isAsset), equity: -sum((c) => !isAsset(c)) };
}

/** Hal yang membuat laporan terlihat janggal bagi orang luar. Kosong = tidak ada. */
export function bookWarnings(b: Book, wallets: Pick<Wallet, 'code' | 'balance'>[], current: boolean): string[] {
  const out = b.accounts.filter((a) => isAsset(a.code) && a.close < 0).map((a) => `${a.name} minus`);
  if (b.assets !== b.equity) out.push('Harta dan modal tidak sama');
  // Bulan berjalan memuat semua jurnal, jadi saldo buku harus sama dengan tab Dompet.
  if (current) {
    const close = new Map(b.accounts.map((a) => [a.code, a.close]));
    if (wallets.some((w) => w.code !== undefined && (close.get(w.code) ?? 0) !== w.balance)) out.push('Saldo dompet belum sama dengan jurnalnya');
  }
  return out;
}

const T = 'Neraca Saldo';
const n = (v: number, f?: string, s: 'num' | 'sumNum' | 'totalNum' = 'num'): XCell => ({ v: v || 0, f, s }); // `|| 0`: -0 → 0

export function bookSheets(b: Book, business: string): XSheet[] {
  const day = (d: string) => Number(d.slice(8));
  const name = monthName(b.month);
  const partial = b.until < lastDay(b.month) ? ' · bulan belum selesai' : '';
  const span = `1–${day(b.until)} ${name} · dalam Rupiah${partial}`;
  const top = (title: string, sub: string): XCell[][] => [[{ v: business, s: 'title' }], [{ v: title, s: 'subtitle' }], [{ v: sub, s: 'muted' }], []];

  const HEAD = 5;
  const end = HEAD + b.rows.length;
  const jurnal: XSheet = {
    name: 'Jurnal',
    widths: [13, 10, 32, 46, 14, 14],
    headRow: HEAD,
    filterTo: end,
    rows: [
      ...top('Jurnal', span),
      ['Tanggal', 'No. akun', 'Akun', 'Keterangan', 'Debit', 'Kredit'].map((v, i) => ({ v, s: i > 3 ? 'headRight' : 'head' }) as XCell),
      ...b.rows.map((r): XCell[] => [{ v: excelDate(r.day), s: 'date' }, { v: r.code, s: 'code' }, { v: r.account }, { v: r.note }, r.debit ? n(r.debit) : null, r.credit ? n(r.credit) : null]),
      [null, null, null, { v: 'Jumlah', s: 'total' }, n(b.rows.reduce((s, r) => s + r.debit, 0), `SUM(E${HEAD + 1}:E${end})`, 'totalNum'), n(b.rows.reduce((s, r) => s + r.credit, 0), `SUM(F${HEAD + 1}:F${end})`, 'totalNum')],
    ],
  };

  const row = new Map(b.accounts.map((a, i) => [a.code, HEAD + 1 + i]));
  const last = HEAD + b.accounts.length;
  const pull = (c: 'E' | 'F', i: number) => `SUMIFS(Jurnal!$${c}$${HEAD + 1}:$${c}$${end},Jurnal!$B$${HEAD + 1}:$B$${end},A${i})`;
  const total = (k: 'open' | 'debit' | 'credit' | 'close') => b.accounts.reduce((s, a) => s + a[k], 0);
  const saldo: XSheet = {
    name: T,
    widths: [10, 34, 16, 16, 16, 16],
    headRow: HEAD,
    rows: [
      ...top(T, `${span} · saldo kredit ditulis dalam kurung`),
      ['No. akun', 'Akun', 'Saldo awal', 'Debit', 'Kredit', 'Saldo akhir'].map((v, i) => ({ v, s: i > 1 ? 'headRight' : 'head' }) as XCell),
      ...b.accounts.map((a, k): XCell[] => {
        const i = HEAD + 1 + k;
        return [{ v: a.code, s: 'code' }, { v: a.name }, n(a.open), n(a.debit, pull('E', i)), n(a.credit, pull('F', i)), n(a.close, `C${i}+D${i}-E${i}`)];
      }),
      [{ s: 'total' }, { v: 'Jumlah', s: 'total' }, ...(['open', 'debit', 'credit', 'close'] as const).map((k, i) => n(total(k), `SUM(${'CDEF'[i]}${HEAD + 1}:${'CDEF'[i]}${last})`, 'totalNum'))],
      [null, { v: 'Jumlah saldo awal dan saldo akhir harus nol (-): tanda bukunya seimbang.', s: 'muted' }],
    ],
  };

  /** Baris-baris satu kelompok akun lalu jumlahnya; mengembalikan nomor baris jumlah. */
  const group = (rows: XCell[][], title: string, ok: (c: number) => boolean, sign: 1 | -1, sumLabel: string, value: number, strong = false) => {
    rows.push([{ v: title, s: 'bold' }]);
    const from = rows.length + 1;
    for (const a of b.accounts.filter((x) => ok(x.code))) rows.push([{ v: a.name }, n(sign * a.close, `${sign < 0 ? '-' : ''}'${T}'!F${row.get(a.code)}`)]);
    if (rows.length < from) rows.push([{ v: 'Tidak ada' }, n(0)]);
    rows.push([{ v: sumLabel, s: strong ? 'total' : 'sum' }, n(value, `SUM(B${from}:B${rows.length})`, strong ? 'totalNum' : 'sumNum')]);
    return rows.length;
  };

  const lr = top('Laba Rugi', `Untuk periode ${span}`);
  const rRev = group(lr, 'Pendapatan', (c) => c >= 4000 && c < 5000, -1, 'Jumlah pendapatan', b.revenue);
  lr.push([]);
  const rCost = group(lr, 'Harga Pokok Penjualan', (c) => c >= 5000 && c < 6000, 1, 'Jumlah HPP', b.cost);
  lr.push([]);
  lr.push([{ v: 'Laba kotor', s: 'sum' }, n(b.revenue - b.cost, `B${rRev}-B${rCost}`, 'sumNum')]);
  const rGross = lr.length;
  lr.push([]);
  const rExp = group(lr, 'Beban', (c) => c >= 6000, 1, 'Jumlah beban', b.expense);
  lr.push([]);
  lr.push([{ v: b.net < 0 ? 'RUGI BERSIH' : 'LABA BERSIH', s: 'total' }, n(b.net, `B${rGross}-B${rExp}`, 'totalNum')]);
  const rNet = lr.length;

  const ne = top('Neraca', `Per ${day(b.until)} ${name} · dalam Rupiah${partial}`);
  const rAsset = group(ne, 'Harta', isAsset, 1, 'JUMLAH HARTA', b.assets, true);
  ne.push([], [{ v: 'Utang', s: 'bold' }], [{ v: 'Utang usaha (tidak dicatat di KeudeQu)' }, n(0)]);
  const rDebt = ne.length;
  ne.push([], [{ v: 'Modal', s: 'bold' }]);
  const from = ne.length + 1;
  const eq = (code: number, label: string) => {
    const a = b.accounts.find((x) => x.code === code);
    ne.push([{ v: label }, a ? n(-a.close, `-'${T}'!F${row.get(code)}`) : n(0)]);
  };
  eq(ACCOUNT_CODE.equity, 'Modal Pemilik');
  eq(RETAINED.code, 'Laba bulan-bulan sebelumnya');
  ne.push([{ v: `${b.net < 0 ? 'Rugi' : 'Laba'} bersih bulan ini` }, n(b.net, `'Laba Rugi'!B${rNet}`)]);
  eq(ACCOUNT_CODE.drawing, 'Prive (diambil pemilik)');
  ne.push([{ v: 'JUMLAH UTANG DAN MODAL', s: 'total' }, n(b.equity, `B${rDebt}+SUM(B${from}:B${ne.length})`, 'totalNum')]);
  const rEq = ne.length;
  ne.push([], [{ v: 'Pemeriksaan' }, { v: b.assets === b.equity ? 'Seimbang' : 'TIDAK SEIMBANG', f: `IF(B${rAsset}=B${rEq},"Seimbang","TIDAK SEIMBANG")`, s: 'right' }]);

  return [{ name: 'Laba Rugi', widths: [44, 20], rows: lr }, { name: 'Neraca', widths: [44, 20], rows: ne }, saldo, jurnal];
}
