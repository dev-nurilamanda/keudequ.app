/**
 * Dompet & jurnal double entry — hitungan murni (tanpa Firebase), mudah diuji.
 *
 * Setiap uang bergerak = satu JURNAL berisi baris { acc, amt }: amt positif = DEBIT, negatif = KREDIT.
 * Jurnal sah hanya bila jumlah semua baris = 0 (debit = kredit); server menolak yang tidak seimbang.
 * Saldo dompet = jumlah baris akunnya ("w:<id>") — angka `balance` di dokumen dompet hanya ringkasan
 * yang ikut di-increment dalam batch yang sama, seperti dailySummary.
 *
 * Akun: w:<walletId> (dompet), revenue (pendapatan), cogs (modal/HPP), stock (persediaan / modal di luar
 * dompet), receivable (piutang/utang pelanggan), lent (piutang lain: uang dipinjamkan, loans.ts), equity (modal pemilik: saldo awal & tambah modal),
 * drawing (prive: uang usaha diambil pemilik), fee (beban admin bank).
 */

import { formatNumber } from './format.ts';
import { findPlatform, platformKey } from './platforms.ts';

/** goods = nilai barang di rak (Persediaan): harta, tapi bukan uang (Nuril 23 Des). */
export type WalletKind = 'cash' | 'bank' | 'ewallet' | 'server' | 'goods';

export type Wallet = {
  id: string;
  name: string;
  kind: WalletKind;
  /** Muncul sebagai cara bayar saat menjual. */
  payable: boolean;
  /** Boleh dipilih sebagai "Sumber modal" produk; modal terjual dipotong dari saldo dompet ini. */
  source: boolean;
  /** Ingatkan "Saldo menipis" bila saldo di bawah angka ini. */
  lowAt?: number;
  balance: number;
  /** Saldo awal sudah diisi. */
  opened: boolean;
  active: boolean;
  order: number;
  /** Nomor akun (accountCodes.ts), tetap sejak pertama diberikan. */
  code?: number;
  pending?: boolean;
};

export type JournalKind = 'opening' | 'sale' | 'void' | 'unvoid' | 'move' | 'capital' | 'drawing' | 'expense' | 'unexpense';
/**
 * Mutasi khusus di jurnal `move` (hanya pemilik, dijaga rules):
 *   settle/unsettle = pelunasan bon & pembatalannya (ref = penjualan), count = hitung fisik laci,
 *   lend/repay/unlend = piutang lain: dipinjamkan, dibayar kembali, dibatalkan (ref = ID piutang),
 *   income/unincome = bunga atau cashback, dan pembatalannya (income.ts; ref = jurnal asal).
 */
export type MoveAct = 'settle' | 'unsettle' | 'count' | 'lend' | 'repay' | 'unlend' | 'income' | 'unincome';
export type Line = { acc: string; amt: number };

export type Journal = {
  id: string;
  day: string;
  at: number;
  kind: JournalKind;
  note: string;
  ref?: string;
  lines: Line[];
  wallets: string[];
  /** Nama dompet asal/tujuan saat pindah saldo (nama boleh diganti kemudian, jurnal tidak). */
  meta?: { from?: string; to?: string; trx?: 'transfer' | 'withdraw'; cat?: string; act?: MoveAct; counted?: number; feeBy?: string; /** Piutang lain: siapa, dan janji kembali "yyyy-mm-dd". */ who?: string; due?: string; /** Pembagian laba bulan "yyyy-mm" ini. */ share?: string; /** Bagian yang tetap jadi modal saat dibagi. */ kept?: number; /** Ambil darurat: `nextAmt` dari jurnal ini memotong jatah bulan `next` ("yyyy-mm"). */ next?: string; nextAmt?: number; /** Batal/pulih: hari penjualannya, supaya koreksi bulan lain dikenali (closing.ts). */ of?: string; /** Batal/pulih yang masuk hari ini, bukan hari penjualannya. */ late?: boolean; /** Waktu sebenarnya dicatat, bila `at` ditaruh di hari sebelumnya. */ done?: number };
  /** UID pencatat. */
  by?: string;
  pending?: boolean;
};

export const CASH_WALLET = 'cash';
/** Sama dengan batas di firestore.rules: 4 baris tetap (bayar, diskon, pendapatan, modal) + 8 sumber modal. */
export const MAX_LINES = 12;
const MAX_SOURCES = MAX_LINES - 4;

export const KIND_LABEL: Record<WalletKind, string> = {
  cash: 'Tunai',
  bank: 'Bank',
  ewallet: 'E-wallet',
  server: 'Server',
  goods: 'Barang',
};

export const KIND_HINT: Record<WalletKind, string> = {
  cash: 'Tunai',
  bank: 'Bank',
  ewallet: 'E-wallet',
  server: 'Server pulsa',
  goods: 'Nilai barang di rak',
};

export const wacc = (walletId: string) => `w:${walletId}`;
export const walletOf = (acc: string) => (acc.startsWith('w:') ? acc.slice(2) : null);

/** Gabungkan baris berakun sama; buang yang nol. */
export function mergeLines(lines: Line[]): Line[] {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.acc, (m.get(l.acc) ?? 0) + l.amt);
  return [...m].filter(([, amt]) => amt !== 0).map(([acc, amt]) => ({ acc, amt }));
}

export const isBalanced = (lines: Line[]) =>
  lines.length >= 2 &&
  lines.length <= MAX_LINES &&
  lines.every((l) => Number.isInteger(l.amt)) &&
  lines.reduce((s, l) => s + l.amt, 0) === 0;

/** Perubahan saldo per dompet dari satu jurnal. */
export function walletDeltas(lines: Line[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of lines) {
    const w = walletOf(l.acc);
    if (w) out[w] = (out[w] ?? 0) + l.amt;
  }
  return out;
}

export const reverseLines = (lines: Line[]): Line[] => lines.map((l) => ({ acc: l.acc, amt: -l.amt }));

/** Saldo awal: Dompet (D) / Modal pemilik (K). Bukan pendapatan. */
export const openingLines = (walletId: string, amount: number): Line[] =>
  amount > 0 ? [{ acc: wacc(walletId), amt: amount }, { acc: 'equity', amt: -amount }] : [];

/** Uang pemilik: Tambah modal / Ambil pribadi (prive). */
export type OwnerMode = 'capital' | 'drawing';

/**
 * Tambah modal: Dompet (D) / Modal pemilik (K) — sama dengan saldo awal, kapan saja.
 * Ambil pribadi (prive): Prive (D) / Dompet (K) — BUKAN beban: untung tidak berubah, uang di dompet berkurang.
 * Prive punya akun sendiri (`drawing`) supaya Laporan bisa menampilkan "Diambil pemilik" terpisah dari modal.
 */
export function ownerLines(mode: OwnerMode, walletId: string, amount: number): Line[] {
  if (!(amount > 0)) return [];
  return mode === 'capital'
    ? [{ acc: wacc(walletId), amt: amount }, { acc: 'equity', amt: -amount }]
    : [{ acc: 'drawing', amt: amount }, { acc: wacc(walletId), amt: -amount }];
}

/**
 * Tambah modal pertama ke dompet yang saldo awalnya belum diisi = mulai dari Rp0 (temuan Nuril 20 Des):
 * dompet ikut ditandai sudah dibuka, jadi Total tidak lagi dianggap "belum lengkap".
 */
export const opensOnOwnerMoney = (w: Pick<Wallet, 'opened'>, mode: OwnerMode) => mode === 'capital' && !w.opened;

export function validateOwner(wallet: Wallet | undefined, amount: number): string | null {
  if (!wallet) return 'Pilih dompet.';
  if (!(amount > 0)) return 'Isi jumlah.';
  return null;
}

/**
 * Pindah saldo (setor laci → bank, top-up server, dll):
 * Tujuan (D) jumlah; Biaya admin (D) biaya; Asal (K) jumlah + biaya.
 */
export function moveLines(from: string, to: string, amount: number, fee = 0): Line[] {
  return mergeLines([
    { acc: wacc(to), amt: amount },
    { acc: 'fee', amt: fee },
    { acc: wacc(from), amt: -(amount + fee) },
  ]);
}

/** Pelunasan bon: Dompet (D) / Piutang (K). BUKAN pendapatan: sudah dihitung saat bon dibuat. */
export const settleLines = (walletId: string, amount: number): Line[] =>
  amount > 0 ? [{ acc: wacc(walletId), amt: amount }, { acc: 'receivable', amt: -amount }] : [];

/**
 * Hitung fisik laci: saldo laci disamakan dengan hasil hitungan, selisihnya ke akun `cashdiff`.
 * Tanpa penyesuaian ini, kurang Rp5.000 hari ini akan terhitung lagi besok.
 * Selisih 0 tetap dijurnal (baris 0) sebagai bukti laci sudah dihitung.
 */
export const countLines = (diff: number): Line[] => [
  { acc: wacc(CASH_WALLET), amt: diff },
  { acc: 'cashdiff', amt: diff ? -diff : 0 },
];

type SaleForJournal = {
  /** Yang dibayar pelanggan (bersih, sesudah diskon). */
  total: number;
  /** Diskon (pengurang pendapatan); pendapatan dicatat penuh = total + discount. */
  discount?: number;
  paymentMethod: string;
  accountId?: string;
  /** Bayar campur: bagian yang masuk dompet lain, sisanya ke dompet bayar utama. */
  split?: { id: string; amount: number };
  items: { type?: string; cost?: number; qty: number; source?: string }[];
};

/** Dompet tempat uang penjualan masuk; null = utang (piutang) atau dompet belum ada. */
export function payAccount(sale: Pick<SaleForJournal, 'paymentMethod' | 'accountId'>, wallets: Wallet[]): string | null {
  if (sale.paymentMethod === 'debt') return 'receivable';
  const id = sale.paymentMethod === 'cash' ? CASH_WALLET : sale.paymentMethod === 'account' ? sale.accountId : undefined;
  return id && wallets.some((w) => w.id === id) ? wacc(id) : null;
}

/**
 * Jurnal penjualan:
 *   Dompet bayar / Piutang (D) total  ·  Pendapatan (K) total
 *   Modal/HPP (D) modal  ·  Dompet sumber modal (K) — mis. jual pulsa Digipos mengurangi saldo Digipos —
 *   Barang fisik tanpa dompet sumber memotong dompet berjenis Barang bila ada;
 *   selain itu akun Persediaan (K).
 * null = tidak dijurnal (dompet bayar belum ada).
 */
/** Dompet yang boleh jadi sumber modal: aktif, bukan tunai, dan diizinkan pemilik. */
export const isSource = (w: Wallet) => w.active && w.kind !== 'cash' && w.source;

/**
 * Barang digital yang modalnya TIDAK akan memotong dompet mana pun: sumbernya kosong, dompetnya belum
 * dibuat, nonaktif, atau bukan sumber modal. Dipakai untuk memperingatkan sebelum simpan (Nuril 22 Des:
 * tiga paket Digipos terjual tanpa memotong apa pun). Isi = nama sumber; '' = sumber kosong.
 */
export function uncutSources(items: { type: string; cost?: number; qty: number; source?: string }[], wallets: Wallet[]): string[] {
  const known = new Set(wallets.filter(isSource).map((w) => platformKey(w.name)));
  const out = new Set<string>();
  for (const it of items) {
    if (it.type !== 'digital' || !((it.cost ?? 0) * it.qty)) continue;
    const s = it.source?.trim() ?? '';
    if (!s || !known.has(platformKey(s))) out.add(s);
  }
  return [...out];
}

/** Nama bawaan dompet barang. Diisi lewat Pindah saldo saat kulakan (Nuril 23 Des). */
export const STOCK_WALLET = 'Persediaan';

export function saleLines(sale: SaleForJournal, wallets: Wallet[]): Line[] | null {
  const pay = payAccount(sale, wallets);
  if (!pay) return null;
  const split = sale.split;
  if (split && !wallets.some((w) => w.id === split.id)) return null;
  // Kunci platform: "Bank Syariah Indonesia" di produk tetap cocok dengan dompet "Bank Syariah Indonesia (BSI)".
  const sources = wallets.filter(isSource);
  const byName = new Map(sources.map((w) => [platformKey(w.name), w.id]));
  // Dompet berjenis Barang; dompet lama bernama "Persediaan" (jenis Server, build #74) tetap dikenali.
  const shelf = sources.find((w) => w.kind === 'goods')?.id ?? byName.get(platformKey(STOCK_WALLET));
  const credits = new Map<string, number>();
  let cost = 0;
  for (const it of sale.items) {
    if (it.cost === undefined) continue;
    const c = it.cost * it.qty;
    if (!c) continue;
    cost += c;
    // Barang fisik tanpa dompet sumber otomatis memotong dompet Persediaan: kasir tidak perlu mengingatnya.
    const w = (it.source ? byName.get(platformKey(it.source)) : undefined) ?? (it.type === 'goods' ? shelf : undefined);
    const acc = w ? wacc(w) : 'stock';
    credits.set(acc, (credits.get(acc) ?? 0) + c);
  }
  // Batas baris jurnal: lebih dari 8 sumber modal dalam satu transaksi → sisanya digabung ke Persediaan.
  const disc = Math.max(0, sale.discount ?? 0);
  const sorted = [...credits].sort((a, b) => b[1] - a[1]);
  const max = split ? MAX_SOURCES - 1 : MAX_SOURCES; // bayar campur memakai satu baris lagi
  const keep = sorted.slice(0, max);
  const rest = sorted.slice(max).reduce((s, [, v]) => s + v, 0);
  if (rest) {
    const i = keep.findIndex(([a]) => a === 'stock');
    if (i >= 0) keep[i] = ['stock', keep[i][1] + rest];
    else keep[keep.length - 1] = ['stock', keep[keep.length - 1][1] + rest];
  }
  return mergeLines([
    { acc: pay, amt: sale.total - (split?.amount ?? 0) },
    ...(split ? [{ acc: wacc(split.id), amt: split.amount }] : []),
    { acc: 'discount', amt: disc },
    { acc: 'revenue', amt: -(sale.total + disc) },
    { acc: 'cogs', amt: cost },
    ...keep.map(([acc, v]) => ({ acc, amt: -v })),
  ]);
}

/** Tempat dana cadangan: bank atau e-wallet. Dompet jenis Tunai ikut terhitung sebagai isi laci, jadi tidak ditawarkan. */
export const isReserve = (w: Pick<Wallet, 'active' | 'kind'>) => w.active && (w.kind === 'bank' || w.kind === 'ewallet');

/** Total uang di semua dompet aktif. Barang tidak ikut: harta, tapi tidak bisa dipakai membayar. */
export const totalBalance = (wallets: Wallet[]) => wallets.filter((w) => w.active && w.kind !== 'goods').reduce((s, w) => s + w.balance, 0);

/**
 * Tombol "Isi saldo awal" muncul bila: saldo awal belum diisi (dompet bawaan), ATAU dompet belum punya
 * mutasi sama sekali (dibuat dengan saldo awal dikosongkan — temuan Nuril 20 Des). Begitu ada mutasi,
 * saldo awal tidak lagi masuk akal; uang masuk dari luar dicatat lewat jalur lain.
 * mutations = jumlah mutasi 60 hari terakhir; null = belum dimuat (tombol disembunyikan dulu).
 * Dompet yang lama diam tapi masih bersaldo sudah pernah diisi: mengisinya lagi menggandakan uangnya.
 */
export const canSetOpening = (w: Pick<Wallet, 'opened' | 'active' | 'balance'>, mutations: number | null) =>
  w.active && (!w.opened || (mutations === 0 && w.balance === 0));

export const isLow = (w: Wallet) => w.lowAt !== undefined && w.lowAt > 0 && w.balance < w.lowAt;

/**
 * Mutasi satu dompet, terbaru dulu, dengan saldo SESUDAH tiap mutasi —
 * dihitung mundur dari saldo sekarang.
 */
export function walletRows(journals: Journal[], walletId: string, balance: number) {
  const acc = wacc(walletId);
  const sorted = [...journals].sort((a, b) => b.at - a.at || (b.id < a.id ? -1 : 1));
  let after = balance;
  return sorted
    .map((j) => ({ j, amount: j.lines.filter((l) => l.acc === acc).reduce((s, l) => s + l.amt, 0) }))
    .filter((r) => r.amount !== 0)
    .map((r) => {
      const row = { ...r, after };
      after -= r.amount;
      return row;
    });
}

/** Judul & keterangan mutasi dari sudut satu dompet. */
/** Nama dompet di jurnal lama ditampilkan resmi ("Dana" -> "DANA"); jurnal tidak diubah. */
const shown = (n?: string) => (n ? (findPlatform(n)?.name ?? n) : n);

/** Catatan pemilik di Pindah saldo; catatan otomatis lama "Biaya admin N" diabaikan. */
export const moveNote = (j: Pick<Journal, 'note'>) => (/^Biaya admin \d+$/.test(j.note) ? '' : j.note.trim());

/** Siapa yang bisa memotong admin saat pindah saldo. Uang tunai tidak memotong apa-apa; yang memungut tempat setor/tariknya. */
export const feeTaker = (w: Pick<Wallet, 'kind' | 'name'> | undefined, fallback: string) =>
  !w ? fallback : w.kind === 'cash' ? 'Agen / loket' : (findPlatform(w.name)?.short ?? w.name);

export function describe(j: Journal, walletId: string, amount: number): { title: string; sub: string } {
  switch (j.kind) {
    case 'opening':
      return { title: 'Saldo awal', sub: 'Modal masuk, bukan pendapatan' };
    case 'move': {
      if (j.meta?.act === 'settle') return { title: 'Pelunasan bon', sub: j.note };
      if (j.meta?.act === 'unsettle') return { title: 'Pelunasan bon dibatalkan', sub: j.note };
      if (j.meta?.act === 'count') return { title: amount < 0 ? 'Laci kurang saat dihitung' : 'Laci lebih saat dihitung', sub: 'Disamakan dengan hitungan fisik' };
      if (j.meta?.act === 'lend') return { title: `Dipinjamkan ke ${j.meta.who ?? 'orang lain'}`, sub: j.note };
      if (j.meta?.act === 'repay') return { title: `${j.meta.who ?? 'Piutang'} membayar kembali`, sub: j.note };
      if (j.meta?.act === 'unlend') return { title: `Piutang ${j.meta.who ?? ''} dibatalkan`.replace('  ', ' '), sub: j.note };
      if (j.meta?.act === 'income') return { title: j.note, sub: 'Pendapatan lain' };
      if (j.meta?.act === 'unincome') return { title: `${j.note} dibatalkan`, sub: 'Pendapatan lain' };
      // Catatan pemilik (Nuril 21 Des) menggantikan "Pindah saldo".
      const what = moveNote(j) || 'Pindah saldo';
      const fee = amount < 0 ? j.lines.reduce((s, l) => s + (l.acc === 'fee' ? l.amt : 0), 0) : 0;
      const sub = fee ? `${what} + admin ${formatNumber(fee)}` : what;
      return amount > 0
        ? { title: `Dari ${shown(j.meta?.from) ?? 'dompet lain'}`, sub }
        : { title: `Ke ${shown(j.meta?.to) ?? 'dompet lain'}`, sub };
    }
    case 'capital':
      return { title: 'Tambah modal', sub: j.note };
    case 'drawing':
      return { title: 'Ambil pribadi', sub: j.note };
    case 'expense':
      return { title: j.meta?.cat ?? 'Pengeluaran', sub: j.note ? `Pengeluaran · ${j.note}` : 'Pengeluaran' };
    case 'unexpense':
      return { title: `${j.meta?.cat ?? 'Pengeluaran'} dibatalkan`, sub: j.note };
    case 'void':
      return { title: `${j.meta?.trx ? 'Transaksi' : 'Penjualan'} dibatalkan`, sub: j.note };
    case 'unvoid':
      return { title: `${j.meta?.trx ? 'Transaksi' : 'Penjualan'} dipulihkan`, sub: j.note };
    default:
      // Transfer / Tarik tunai: nominal titipan pelanggan, bukan penjualan atau modal.
      if (j.meta?.trx === 'transfer') return { title: `Transfer ke ${j.meta.to ?? 'pelanggan'}`, sub: j.note };
      if (j.meta?.trx === 'withdraw') return { title: `Tarik tunai dari ${j.meta.from ?? 'pelanggan'}`, sub: j.note };
      return { title: amount > 0 ? 'Penjualan' : 'Modal terjual', sub: j.note };
  }
}

/** ID jurnal yang terurut waktu: urutan dokumen = urutan kejadian (query tanpa indeks komposit). */
export const journalId = (ms: number, rand: string) => `${String(ms).padStart(13, '0')}_${rand}`;

export function validateWallet(w: { name: string; lowAt?: number }, others: Wallet[], selfId?: string): string | null {
  const n = w.name.trim();
  if (!n) return 'Nama dompet wajib diisi.';
  if (n.length > 40) return 'Nama dompet maksimal 40 karakter.';
  const same = others.find((o) => o.id !== selfId && platformKey(o.name) === platformKey(n));
  if (same) return `Dompet "${same.name}" sudah ada.`;
  return null;
}

export function validateMove(from: Wallet | undefined, to: Wallet | undefined, amount: number, fee: number): string | null {
  if (!from || !to) return 'Pilih dompet asal dan tujuan.';
  if (from.id === to.id) return 'Dompet asal dan tujuan tidak boleh sama.';
  if (!(amount > 0)) return 'Isi jumlah yang dipindah.';
  if (amount + fee > from.balance) return `Saldo ${from.name} tidak cukup.`;
  return null;
}

/** Jurnal yang menyangkut uang pemilik: saldo awal & tambah modal (modal masuk), ambil pribadi (prive). */
export const OWNER_KINDS: JournalKind[] = ['opening', 'capital', 'drawing'];

export type OwnerRow = { j: Journal; amount: number; walletId: string | null };

/**
 * Ringkasan akun "Uang pemilik" untuk satu bulan ("2026-12"):
 *   drawn = prive bulan itu, capital = modal masuk bulan itu, drawnYear = prive sejak 1 Januari tahun itu
 *   sampai akhir bulan itu. rows: + modal masuk, − prive (terbaru di atas).
 */
export function ownerSummary(journals: Journal[], month: string) {
  const year = month.slice(0, 4);
  let drawn = 0;
  let capital = 0;
  let drawnYear = 0;
  const rows: OwnerRow[] = [];
  for (const j of journals) {
    if (!OWNER_KINDS.includes(j.kind)) continue;
    const m = j.day.slice(0, 7);
    const amount =
      j.kind === 'drawing'
        ? -j.lines.filter((l) => l.acc === 'drawing').reduce((s, l) => s + l.amt, 0)
        : -j.lines.filter((l) => l.acc === 'equity').reduce((s, l) => s + l.amt, 0);
    if (!amount) continue;
    if (j.kind === 'drawing' && m.startsWith(year) && m <= month) drawnYear += -amount;
    if (m !== month) continue;
    if (amount < 0) drawn += -amount;
    else capital += amount;
    const w = j.lines.map((l) => walletOf(l.acc)).find(Boolean) ?? null;
    rows.push({ j, amount, walletId: w });
  }
  rows.sort((a, b) => b.j.at - a.j.at);
  return { drawn, capital, drawnYear, rows };
}

/** "2026-12" digeser n bulan. */
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Dompet bank/e-wallet yang tulisannya beda dari nama resmi ("Dana" → "DANA",
 * "Bank Syariah Indonesia" → "Bank Syariah Indonesia (BSI)"). Dilewati bila ada dompet lain dengan platform sama.
 */
export function walletRenames(wallets: Wallet[]): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  for (const w of wallets) {
    if (w.kind !== 'bank' && w.kind !== 'ewallet') continue;
    const p = findPlatform(w.name);
    if (!p || p.name === w.name) continue;
    if (wallets.some((o) => o.id !== w.id && findPlatform(o.name)?.name === p.name)) continue;
    out.push({ id: w.id, name: p.name });
  }
  return out;
}
