import type { Sale } from './ledger.ts';
import { paymentLabel, saleTitle } from './ledger.ts';
import { settlementsOn } from './bon.ts';
import { isIncome } from './income.ts';
import { LOAN_ACTS } from './loans.ts';
import { walletAccount } from './journalSheet.ts';
import { formatNumber } from './format.ts';
import { findPlatform } from './platforms.ts';
import { CASH_WALLET, OWNER_KINDS, moveNote, walletDeltas, walletOf, type Journal, type Line, type Wallet } from './wallets.ts';

/**
 * Riwayat (permintaan Nuril 23 Des): semua kejadian uang satu hari dalam satu daftar, dari jurnal asli.
 * Hanya untuk dilihat. Transaksi batal tetap tampil: kejadiannya dan pembatalannya, masing-masing satu baris.
 */
export const HISTORY_GROUPS = ['Penjualan', 'Piutang', 'Pengeluaran', 'Dompet'];

export type HistoryIcon = 'sale' | 'debt' | 'transfer' | 'withdraw' | 'void' | 'expense' | 'settle' | 'count' | 'move' | 'owner' | 'income';

export type HistoryEvent = {
  id: string;
  at: number;
  /** Waktu sebenarnya dicatat, bila dimasukkan ke hari sebelumnya. */
  done?: number;
  groups: string[];
  icon: HistoryIcon;
  title: string;
  sub: string;
  /** Bertanda: + masuk, − keluar. `flat` = hanya pindah tempat atau dihitung. */
  amount: number;
  tone: 'in' | 'out' | 'debt' | 'flat';
  facts: [string, string][];
  /** Debit +, kredit −. Kosong = tidak ada yang dijurnal. */
  lines: { account: string; amt: number }[];
  /** Alasan bila `lines` kosong. */
  empty?: string;
  /** Penjualan asalnya, untuk "Lihat transaksi". */
  saleId?: string;
  pending: boolean;
};

type W = Pick<Wallet, 'id' | 'name'>;

const direction = (n: number) => (n < 0 ? 'out' : n > 0 ? 'in' : 'flat') as HistoryEvent['tone'];
const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ');

/** Nama akun sama dengan hasil "Salin jurnal", supaya yang dilihat di sini cocok dengan Google Sheet. */
export function accountName(acc: string, trx: 'transfer' | 'withdraw' | undefined, wallets: W[]): string {
  const id = walletOf(acc);
  if (id) {
    const w = wallets.find((x) => x.id === id);
    return w ? walletAccount(w) : 'Dompet terhapus';
  }
  if (acc.startsWith('expense:') || acc === 'fee') return 'Pengeluaran';
  if (isIncome(acc)) return 'Pendapatan Lain-lain';
  switch (acc) {
    case 'revenue':
      return trx === 'transfer' ? 'Pendapatan Transfer' : trx === 'withdraw' ? 'Pendapatan Tarik Tunai' : 'Penjualan';
    case 'cogs':
      return trx ? 'Pengeluaran' : 'HPP'; // biaya bank jasa = pengeluaran, sama dengan Laporan
    case 'discount':
      return 'Diskon';
    case 'stock':
      return 'Persediaan';
    case 'receivable':
      return 'Piutang';
    case 'lent':
      return 'Piutang Lain-lain';
    case 'equity':
      return 'Modal Pemilik';
    case 'drawing':
      return 'Prive';
    case 'cashdiff':
      return 'Selisih Kas';
    default:
      return acc;
  }
}

export function historyEvents(input: {
  day: string;
  journals: Journal[];
  sales: Sale[];
  /** Semua bon & pelunasannya: bon yang dibayar hari ini bisa dibuat hari lain. null = gagal dimuat, sisa tidak ditampilkan. */
  bons: { sales: Sale[]; journals: Journal[] } | null;
  wallets: W[];
  /** Tambah modal, saldo awal, dan ambil pribadi hanya untuk pemilik (Nuril 23 Des). */
  isOwner: boolean;
  ownerUid: string;
}): HistoryEvent[] {
  const { day, journals, sales, bons, wallets, isOwner, ownerUid } = input;
  const settlementOf = new Map((bons ? settlementsOn(day, bons.sales, bons.journals) : []).map((s) => [s.id, s]));
  const saleOf = new Map(sales.map((s) => [s.id, s]));
  /** Nama pendek untuk daftar: "Kas Tunai", "BSI". */
  const short = (id: string | null | undefined) => {
    if (!id) return '';
    if (id === CASH_WALLET) return 'Kas Tunai';
    const w = wallets.find((x) => x.id === id);
    return w ? (findPlatform(w.name)?.short ?? w.name) : 'dompet terhapus';
  };
  const sum = (lines: Line[], ...accs: string[]) => lines.reduce((s, l) => (accs.includes(l.acc) ? s + l.amt : s), 0);
  const walletWhere = (lines: Line[], ok: (amt: number) => boolean) => walletOf(lines.find((l) => walletOf(l.acc) && ok(l.amt))?.acc ?? '');

  const out: HistoryEvent[] = [];
  const journaled = new Set<string>();
  for (const j of journals) {
    if (j.day !== day) continue;
    if (j.kind === 'sale' && j.ref) journaled.add(j.ref);
    if (!isOwner && OWNER_KINDS.includes(j.kind)) continue;
    // Siapa yang meminjam uang usaha hanya urusan pemilik (Nuril 30 Des).
    if (!isOwner && j.meta?.act && LOAN_ACTS.includes(j.meta.act)) continue;
    const by: [string, string][] = j.by ? [['Dicatat oleh', j.by === ownerUid ? 'Pemilik' : 'Kasir']] : [];
    const note = j.note.trim();
    const base = {
      id: j.id,
      at: j.at,
      done: j.meta?.done,
      lines: j.lines.filter((l) => l.amt !== 0).map((l) => ({ account: accountName(l.acc, j.meta?.trx, wallets), amt: l.amt })),
      pending: !!j.pending,
    };
    const add = (e: Omit<HistoryEvent, 'id' | 'at' | 'done' | 'lines' | 'pending'>) => out.push({ ...base, ...e });

    switch (j.kind) {
      case 'sale':
      case 'void':
      case 'unvoid': {
        const s = j.ref ? saleOf.get(j.ref) : undefined;
        const trx = j.meta?.trx;
        const amount = -sum(j.lines, 'revenue', 'discount'); // yang dibayar pelanggan; batal = minus
        const debt = j.lines.some((l) => l.acc === 'receivable');
        const name = note || 'Penjualan';
        // Baris pertama jurnal penjualan = tempat uangnya masuk (lihat saleLines).
        const paidTo = walletOf(j.lines[0]?.acc ?? '');
        const where = trx
          ? join(s?.trx?.cashback ? 'admin dan cashback' : 'pendapatan admin', debt && `bon ${s?.debtor ?? ''} ${formatNumber(Math.abs(sum(j.lines, 'receivable')))}`.replace(/\s+/g, ' '))
          : debt
            ? `bon ${s?.debtor ?? ''}`.trim()
            : !!paidTo && `${j.kind === 'void' ? 'keluar dari' : 'masuk'} ${short(paidTo)}`;
        add({
          // Bon menjawab dua pertanyaan: berapa penjualan, dan berapa piutang (Nuril 23 Des).
          groups: debt ? ['Penjualan', 'Piutang'] : ['Penjualan'],
          icon: j.kind === 'void' ? 'void' : trx ?? (debt ? 'debt' : 'sale'),
          title: j.kind === 'void' ? `Batal: ${name}` : j.kind === 'unvoid' ? `Dipulihkan: ${name}` : name,
          sub: join(where, j.kind === 'sale' && s?.voided && 'sudah dibatalkan'),
          amount,
          tone: debt ? 'debt' : direction(amount),
          facts: [
            ...(s && (!trx || debt) ? [['Pembayaran', paymentLabel(s)] as [string, string]] : []),
            ...by,
          ],
          saleId: j.ref,
        });
        break;
      }
      case 'expense':
      case 'unexpense': {
        const cash = Object.values(walletDeltas(j.lines)).reduce((a, b) => a + b, 0);
        const back = j.kind === 'unexpense';
        const cat = j.meta?.cat ?? 'Pengeluaran';
        const w = short(walletWhere(j.lines, () => true));
        add({
          groups: ['Pengeluaran'],
          icon: back ? 'void' : 'expense',
          title: back ? `Batal: ${cat}` : cat,
          sub: join(`${back ? 'kembali ke' : 'dari'} ${w}`, note),
          amount: cash,
          tone: direction(cash),
          facts: [['Jenis', cat], [back ? 'Kembali ke' : 'Dibayar dari', w], ...(note ? [['Catatan', note] as [string, string]] : []), ...by],
        });
        break;
      }
      case 'opening':
      case 'capital':
      case 'drawing': {
        const amount = Object.values(walletDeltas(j.lines)).reduce((a, b) => a + b, 0);
        const w = short(walletWhere(j.lines, () => true));
        const way = amount < 0 ? 'Diambil dari' : 'Masuk ke';
        add({
          groups: ['Dompet'],
          icon: 'owner',
          title: j.kind === 'opening' ? 'Saldo awal' : j.kind === 'capital' ? 'Tambah modal' : 'Ambil pribadi',
          sub: join(`${amount < 0 ? 'dari' : 'masuk'} ${w}`, j.kind !== 'opening' && note),
          amount,
          tone: direction(amount),
          facts: [[way, w], ...(note ? [['Catatan', note] as [string, string]] : []), ...by],
        });
        break;
      }
      case 'move': {
        const act = j.meta?.act;
        if (act === 'settle' || act === 'unsettle') {
          const amount = -sum(j.lines, 'receivable');
          const st = settlementOf.get(j.id);
          const w = [...new Set(j.lines.map((l) => walletOf(l.acc)).filter(Boolean))].map(short).join(', ');
          add({
            groups: ['Piutang', 'Dompet'],
            icon: act === 'settle' ? 'settle' : 'void',
            title: `${act === 'settle' ? '' : 'Batal: '}Pelunasan ${st?.name ?? 'bon'}`,
            // Nama barangnya ada di detail: di sini yang dicari orang adalah sisanya (Nuril 23 Des).
            sub: join(st && st.left !== null ? (st.left ? `sisa ${formatNumber(st.left)}` : 'lunas') : note, `${act === 'settle' ? 'masuk' : 'keluar dari'} ${w}`),
            amount,
            tone: direction(amount),
            facts: [['Bon', st?.item || note || '—'], [act === 'settle' ? 'Masuk ke' : 'Keluar dari', w], ...by],
            saleId: j.ref,
          });
        } else if (act === 'lend' || act === 'repay' || act === 'unlend') {
          const amount = -sum(j.lines, 'lent');
          const w = [...new Set(j.lines.map((l) => walletOf(l.acc)).filter(Boolean))].map(short).join(', ');
          const who = j.meta?.who ?? 'orang lain';
          const way = act === 'lend' ? 'Dari' : act === 'repay' ? 'Masuk ke' : 'Kembali ke';
          add({
            groups: ['Piutang', 'Dompet'],
            icon: act === 'lend' ? 'debt' : act === 'repay' ? 'settle' : 'void',
            title: act === 'lend' ? `Dipinjamkan ke ${who}` : act === 'repay' ? `${who} membayar kembali` : `Batal: Dipinjamkan ke ${who}`,
            sub: join(`${way.toLowerCase()} ${w}`, note.replace(/\s+/g, ' ')),
            amount,
            tone: direction(amount),
            facts: [['Siapa', who], [way, w], ...(note ? [['Untuk apa', note] as [string, string]] : []), ...by],
          });
        } else if (act === 'income' || act === 'unincome') {
          const amount = Object.values(walletDeltas(j.lines)).reduce((a, b) => a + b, 0);
          const w = short(walletWhere(j.lines, () => true));
          const back = act === 'unincome';
          add({
            groups: ['Dompet'],
            icon: back ? 'void' : 'income',
            title: back ? `Batal: ${note}` : note,
            sub: join(`${back ? 'keluar dari' : 'masuk'} ${w}`, 'pendapatan lain'),
            amount,
            tone: direction(amount),
            facts: [[back ? 'Keluar dari' : 'Masuk ke', w], ...by],
          });
        } else if (act === 'count') {
          const diff = walletDeltas(j.lines)[CASH_WALLET] ?? 0;
          const text = diff ? `${diff < 0 ? 'kurang' : 'lebih'} ${formatNumber(Math.abs(diff))}` : 'selisih 0';
          const counted = j.meta?.counted;
          add({
            groups: ['Dompet'],
            icon: 'count',
            title: 'Hitung laci',
            sub: text,
            amount: counted ?? diff,
            tone: 'flat',
            facts: [
              ...(counted === undefined ? [] : [['Hitung fisik', formatNumber(counted)] as [string, string]]),
              ['Selisih', diff ? text : '0'],
              ...by,
            ],
            empty: 'Uang di laci sama dengan catatan, jadi tidak ada yang perlu dijurnal.',
          });
        } else {
          const from = short(walletWhere(j.lines, (a) => a < 0)) || j.meta?.from || 'dompet lain';
          const to = short(walletWhere(j.lines, (a) => a > 0)) || j.meta?.to || 'dompet lain';
          const fee = sum(j.lines, 'fee');
          const own = moveNote(j);
          add({
            // Biaya adminnya terhitung di tab Pengeluaran, jadi ikut tampil di saringan itu.
            groups: fee ? ['Dompet', 'Pengeluaran'] : ['Dompet'],
            icon: 'move',
            title: 'Pindah saldo',
            sub: join(`${from} ke ${to}`, !!fee && `admin ${formatNumber(fee)}`, own),
            amount: Object.values(walletDeltas(j.lines)).filter((a) => a > 0).reduce((a, b) => a + b, 0),
            tone: 'flat',
            facts: [
              ['Dari', from],
              ['Ke', to],
              ...(fee ? [['Biaya admin', formatNumber(fee)] as [string, string]] : []),
              ...(fee && j.meta?.feeBy ? [['Dipotong oleh', j.meta.feeBy] as [string, string]] : []),
              ...(own ? [['Catatan', own] as [string, string]] : []),
              ...by,
            ],
          });
        }
      }
    }
  }

  // Penjualan tanpa jurnal (dompetnya belum ada saat dicatat) tetap ditampilkan, tidak hilang diam-diam.
  for (const s of sales) {
    if (s.day !== day || journaled.has(s.id) || s.journal?.length) continue;
    const debt = s.paymentMethod === 'debt';
    out.push({
      id: `sale:${s.id}`,
      at: s.clientCreatedAt,
      done: s.recordedAt,
      groups: debt ? ['Penjualan', 'Piutang'] : ['Penjualan'],
      icon: debt ? 'debt' : 'sale',
      title: saleTitle(s.items),
      sub: join(debt ? `bon ${s.debtor ?? ''}`.trim() : paymentLabel(s), 'tanpa jurnal', s.voided && 'sudah dibatalkan'),
      amount: s.total,
      tone: debt ? 'debt' : direction(s.total),
      facts: [['Pembayaran', paymentLabel(s)]],
      lines: [],
      empty: 'Dompetnya belum ada saat transaksi ini dicatat, jadi tidak punya jurnal dan tidak mengubah saldo.',
      saleId: s.id,
      pending: s.pending,
    });
  }
  return out.sort((a, b) => b.at - a.at || (b.id < a.id ? -1 : 1));
}
