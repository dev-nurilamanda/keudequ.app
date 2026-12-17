/**
 * Ekspor data ke CSV — murni (tanpa Firebase/berkas), mudah diuji.
 *
 * Pemisah kolom titik koma (;): Excel berbahasa Indonesia memakai koma sebagai tanda desimal,
 * jadi file berpemisah koma akan terbaca satu kolom panjang. Google Sheets mengenali ; otomatis.
 * Diawali BOM UTF-8 supaya huruf seperti "×" dan "é" tidak rusak di Excel.
 */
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
  const y = now.getFullYear();
  const m = now.getMonth();
  if (p === 'thisMonth') return { from: new Date(y, m, 1).getTime() };
  if (p === 'lastMonth') return { from: new Date(y, m - 1, 1).getTime(), to: new Date(y, m, 1).getTime() };
  return { from: 0 };
}

/** Bagian nama file: 2026-12, 2026-11, atau "semua". */
export function periodSlug(p: Period, now = new Date()) {
  if (p === 'all') return 'semua';
  const d = new Date(periodRange(p, now).from);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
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
const date = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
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
  'Untung',
  'Pembayaran',
  'Catatan',
];

/**
 * Satu baris per BARANG (bukan per transaksi), supaya bisa dijumlah & difilter per produk di Excel.
 * Transaksi dibatalkan tetap ikut dengan status "Batal" (jejak tidak hilang, ADR-008) —
 * saat menjumlah, filter Status = "Sah".
 */
export function salesCsv(sales: Sale[]) {
  const rows = [...sales]
    .sort((a, b) => a.clientCreatedAt - b.clientCreatedAt)
    .flatMap((s) =>
      s.items.map((i) => {
        const hasCost = i.cost !== undefined;
        return [
          date(s.clientCreatedAt),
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
          hasCost ? (i.price - (i.cost ?? 0)) * i.qty : '',
          paymentLabel(s),
          s.note,
        ];
      }),
    );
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
