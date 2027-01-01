import { ACCOUNT_CODE } from './accountCodes.ts';
import { incomeName, isIncome } from './income.ts';
import type { Sale } from './ledger.ts';
import { findPlatform } from './platforms.ts';
import { CASH_WALLET, STOCK_WALLET, walletOf, type Journal, type Wallet, type WalletKind } from './wallets.ts';

/**
 * Jurnal satu hari untuk ditempel ke Google Sheet (bentuk dari Nuril, 22 Des):
 *   Tanggal · Nomor akun · Akun · Keterangan · Debit · Kredit
 *
 * Diringkas dari jurnal asli per akun, bukan dihitung ulang. Karena tiap jurnal seimbang, ringkasannya
 * pasti seimbang. Kas & bank berisi PERUBAHAN hari itu, bukan saldo; nominal titipan transfer/tarik tunai
 * sudah termasuk. Kalau semua hari disalin, jumlah tiap akun = saldo di KeudeQu.
 *
 * Pembatalan masuk ke hari pembatalannya: baris yang sudah ditempel kemarin tidak perlu diubah.
 */
export type SheetRow = { code: number | ''; account: string; note: string; debit: number; credit: number };

const PLACES: WalletKind[] = ['cash', 'bank', 'ewallet'];

/** "Ani, Budi +1": yang berutang hari itu, supaya tahu siapa yang ditagih. */
function debtorNames(sales: Pick<Sale, 'paymentMethod' | 'voided' | 'debtor'>[]) {
  const names = [...new Set(sales.filter((s) => s.paymentMethod === 'debt' && !s.voided && s.debtor?.trim()).map((s) => s.debtor!.trim()))];
  return names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
}

/** Nama akun sebuah dompet, sama di Google Sheet dan di Riwayat. */
export const walletAccount = (w: Pick<Wallet, 'id' | 'name'>) => (w.id === CASH_WALLET ? 'Kas Tunai' : (findPlatform(w.name)?.name ?? w.name));

export function journalRows(
  day: string,
  journals: Journal[],
  wallets: Pick<Wallet, 'id' | 'name' | 'kind' | 'order' | 'code'>[],
  sales: Pick<Sale, 'paymentMethod' | 'voided' | 'debtor'>[],
): SheetRow[] {
  const sum = new Map<string, number>();
  const expenseName = new Map<string, string>();
  for (const j of journals) {
    if (j.day !== day) continue;
    const settling = j.meta?.act === 'settle' || j.meta?.act === 'unsettle';
    const repaying = j.meta?.act === 'repay';
    for (const l of j.lines) {
      let key = l.acc;
      // Penjualan dicatat bersih sesudah diskon, sama dengan Laporan.
      if (key === 'revenue' || key === 'discount') key = j.meta?.trx ?? 'sales';
      else if (key === 'cogs' && j.meta?.trx) key = 'fee';
      else if (key === 'receivable' && settling) key = 'settled';
      else if (key === 'lent' && repaying) key = 'repaid';
      else if (key.startsWith('expense:') && j.meta?.cat) expenseName.set(key, j.meta.cat);
      sum.set(key, (sum.get(key) ?? 0) + l.amt);
    }
  }

  const date = sheetDate(day);
  const rows: SheetRow[] = [];
  const put = (key: string, code: number | '', account: string, note: string | ((amt: number) => string)) => {
    const amt = sum.get(key) ?? 0;
    sum.delete(key);
    if (amt) rows.push({ code, account, note: `${typeof note === 'string' ? note : note(amt)} per Tanggal ${date}`, debit: Math.max(amt, 0), credit: Math.max(-amt, 0) });
  };
  const putWallets = (kinds: WalletKind[]) => {
    for (const k of kinds)
      for (const w of wallets.filter((x) => x.kind === k).sort((a, b) => a.order - b.order)) {
        const name = walletAccount(w);
        put(`w:${w.id}`, w.code ?? '', name, (a) => `${w.id === CASH_WALLET ? name : `Saldo ${name}`} ${a > 0 ? 'bertambah' : 'berkurang'}`);
      }
  };

  const debtors = debtorNames(sales);
  putWallets(PLACES);
  put('receivable', ACCOUNT_CODE.receivable, 'Piutang', (a) => (a < 0 ? 'Bon dibatalkan' : debtors ? `Bon ${debtors}` : 'Bon baru'));
  put('settled', ACCOUNT_CODE.receivable, 'Piutang', (a) => (a < 0 ? 'Pelunasan bon' : 'Pelunasan bon dibatalkan'));
  put('lent', ACCOUNT_CODE.lent, 'Piutang Lain-lain', (a) => (a < 0 ? 'Pinjaman dibatalkan' : 'Uang dipinjamkan'));
  put('repaid', ACCOUNT_CODE.lent, 'Piutang Lain-lain', 'Pinjaman dibayar kembali');
  put('sales', ACCOUNT_CODE.sales, 'Penjualan', 'Penjualan');
  put('transfer', ACCOUNT_CODE.transfer, 'Pendapatan Transfer', 'Pendapatan Transfer');
  put('withdraw', ACCOUNT_CODE.withdraw, 'Pendapatan Tarik Tunai', 'Pendapatan Tarik Tunai');
  for (const key of [...sum.keys()].filter(isIncome).sort()) put(key, ACCOUNT_CODE.income, 'Pendapatan Lain-lain', incomeName(key));
  put('cogs', ACCOUNT_CODE.cogs, 'HPP', 'Modal Penjualan');
  putWallets(['server', 'goods']);
  // Nama akun sama = nomor sama: ikut dompet Persediaan bila ada.
  put('stock', wallets.find((w) => w.kind === 'goods' && w.name === STOCK_WALLET)?.code ?? ACCOUNT_CODE.stock, STOCK_WALLET, 'Modal barang terjual');
  for (const key of [...sum.keys()].filter((k) => k.startsWith('expense:')).sort()) put(key, ACCOUNT_CODE.expense, 'Pengeluaran', expenseName.get(key) ?? 'Pengeluaran');
  put('fee', ACCOUNT_CODE.expense, 'Pengeluaran', 'Biaya admin');
  put('cashdiff', ACCOUNT_CODE.cashdiff, 'Selisih Kas', (a) => (a > 0 ? 'Laci kurang' : 'Laci lebih'));
  put('equity', ACCOUNT_CODE.equity, 'Modal Pemilik', 'Modal masuk');
  put('drawing', ACCOUNT_CODE.drawing, 'Prive', 'Ambil pribadi');
  // Akun yang tidak dikenal (mis. dompet terhapus) tetap ditulis: jurnal tidak boleh diam-diam pincang.
  for (const key of [...sum.keys()]) put(key, '', walletOf(key) ? 'Dompet terhapus' : key, 'Mutasi');
  return rows;
}

/** Penjualan yang tidak punya jurnal (dompet bayarnya belum ada saat dicatat), jadi tidak ikut tersalin. */
export const withoutJournal = (sales: Pick<Sale, 'journal' | 'voided'>[]) => sales.filter((s) => !s.voided && !s.journal?.length).length;

/** "2026-12-21" → "21/12/2026" (format tanggal Google Sheet berbahasa Indonesia). */
const sheetDate = (day: string) => day.split('-').reverse().join('/');

/** Tanpa baris judul: di Sheet judulnya cukup sekali, lalu tiap hari ditempel di bawahnya. Angka polos. */
export const journalTsv = (day: string, rows: SheetRow[]) =>
  rows.map((r) => [sheetDate(day), r.code, r.account, r.note.replace(/\s+/g, ' '), r.debit, r.credit].join('\t')).join('\n');
