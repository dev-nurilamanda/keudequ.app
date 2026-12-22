/**
 * Ekspor data ke CSV — murni (tanpa Firebase/berkas), mudah diuji.
 *
 * Pemisah kolom titik koma (;): Excel berbahasa Indonesia memakai koma sebagai tanda desimal,
 * jadi file berpemisah koma akan terbaca satu kolom panjang. Google Sheets mengenali ; otomatis.
 * Diawali BOM UTF-8 supaya huruf seperti "×" dan "é" tidak rusak di Excel.
 */
import { CLOSE_HOUR, dayKey } from './day.ts';
import { paymentLabel, type Sale } from './ledger.ts';
import type { Product, ProductType } from './products';

export const SEP = ';';
const BOM = '\uFEFF';

export type Period = 'thisMonth' | 'lastMonth' | 'all';

export const PERIOD_LABEL: Record<Period, string> = {
  thisMonth: 'Bulan ini',
  lastMonth: 'Bulan lalu',
  all: 'Semua',
};

/** Rentang waktu [from, to) dalam milidetik; `to` kosong = sampai sekarang. */
export function periodRange(p: Period, now = new Date()): { from: number; to?: number } {
  // Bulan mengikuti hari usaha: dimulai tgl 1 pukul 04.00 (src/lib/day.ts).
  const [y, m] = dayKey(now).split('-').map(Number);
  const start = (mm: number) => new Date(y, mm - 1, 1, CLOSE_HOUR).getTime();
  if (p === 'thisMonth') return { from: start(m) };
  if (p === 'lastMonth') return { from: start(m - 1), to: start(m) };
  return { from: 0 };
}

/** Bagian nama file: 2026-12, 2026-11, atau "semua". */
export function periodSlug(p: Period, now = new Date()) {
  if (p === 'all') return 'semua';
  return dayKey(new Date(periodRange(p, now).from)).slice(0, 7);
}

/** Satu sel CSV: dikutip bila mengandung pemisah, kutip, atau baris baru. */
export function cell(v: string | number | undefined | null) {
  if (v === undefined || v === null) return '';
  const s = String(v);
  // Cegah "CSV injection": teks yang diawali = + - @ dijalankan sebagai rumus oleh Excel.
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const row = (cols: (string | number | undefined | null)[]) => cols.map(cell).join(SEP);
const csv = (header: string[], rows: (string | number | undefined | null)[][]) =>
  BOM + [header.join(SEP), ...rows.map(row)].join('\r\n') + '\r\n';

const p2 = (n: number) => String(n).padStart(2, '0');
const time = (ms: number) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};

export const TYPE_LABEL: Record<ProductType, string> = { goods: 'Barang', digital: 'Digital', service: 'Jasa' };

export const SALES_HEADER = [
  'Tanggal',
  'Jam',
  'No. transaksi',
  'Status',
  'Produk',
  'Jenis',
  'Sumber modal',
  'Jumlah',
  'Harga jual satuan',
  'Modal satuan',
  'Total jual',
  'Total modal',
  'Diskon',
  'Untung',
  'Pembayaran',
  'Catatan',
];

/** Bagi diskon satu transaksi ke tiap barang sesuai harganya; jumlahnya selalu pas sama dengan diskonnya. */
export function splitDiscount(discount: number, totals: number[]): number[] {
  const all = totals.reduce((a, b) => a + b, 0);
  if (!discount || !all) return totals.map(() => 0);
  let sum = 0;
  let given = 0;
  return totals.map((t) => {
    sum += t;
    const d = Math.round((discount * sum) / all) - given;
    given += d;
    return d;
  });
}

/**
 * Satu baris per BARANG (bukan per transaksi), supaya bisa dijumlah & difilter per produk di Excel.
 * Transaksi dibatalkan tetap ikut dengan status "Batal" (jejak tidak hilang, ADR-008) —
 * saat menjumlah, filter Status = "Sah".
 */
export function salesCsv(sales: Sale[]) {
  const rows = [...sales]
    .sort((a, b) => a.clientCreatedAt - b.clientCreatedAt)
    .flatMap((s) => {
      const discounts = splitDiscount(s.discount ?? 0, s.items.map((i) => i.price * i.qty));
      return s.items.map((i, n) => {
        const hasCost = i.cost !== undefined;
        return [
          s.day || dayKey(new Date(s.clientCreatedAt)), // tanggal = hari usaha
          time(s.clientCreatedAt),
          s.id.slice(0, 8),
          s.voided ? 'Batal' : 'Sah',
          i.name,
          TYPE_LABEL[i.type] ?? i.type,
          i.source,
          i.qty,
          i.price,
          hasCost ? i.cost : '',
          i.price * i.qty,
          hasCost ? (i.cost ?? 0) * i.qty : '',
          discounts[n],
          hasCost ? (i.price - (i.cost ?? 0)) * i.qty - discounts[n] : '',
          paymentLabel(s),
          s.note,
        ];
      });
    });
  return csv(SALES_HEADER, rows);
}

export const PRODUCTS_HEADER = ['Nama', 'Jenis', 'Kategori', 'Provider', 'Sumber modal', 'Harga jual', 'Modal', 'Stok', 'Satuan', 'Terjual', 'Dijual'];

export function productsCsv(products: Product[]) {
  const rows = [...products]
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    .map((p) => [
      p.name,
      TYPE_LABEL[p.type] ?? p.type,
      p.category,
      p.provider,
      p.source,
      p.price,
      p.cost,
      p.type === 'goods' ? p.stock : '',
      p.unit,
      p.sold ?? 0,
      p.active === false ? 'Tidak' : 'Ya',
    ]);
  return csv(PRODUCTS_HEADER, rows);
}
