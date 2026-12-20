/**
 * Hapus data percobaan (pemilik): Lainnya → Semua tersimpan di server → Hapus data.
 *   trx   = transaksi saja: penjualan, jurnal, ringkasan harian dihapus; saldo dompet 0 ("Atur saldo awal" muncul lagi)
 *   stock = trx + stok barang & jumlah terjual produk jadi 0
 *   all   = trx + produk dihapus + dompet selain Laci tunai dihapus
 * Dompet hanya boleh dihapus bila saldonya 0 (rules) → dihapus di tahap kedua (`after`), setelah saldo di-nol-kan.
 */
export type ResetMode = 'trx' | 'stock' | 'all';

export type ResetData = {
  sales: string[];
  journal: string[];
  summaries: string[];
  products: { id: string; type: string }[];
  wallets: { id: string; kind: string }[];
};

export type ResetPlan = {
  deletes: string[];
  updates: { path: string; data: Record<string, number | boolean> }[];
  after: string[];
};

export const RESET_OPTIONS: { mode: ResetMode; title: string; deleted: string; kept: string }[] = [
  {
    mode: 'trx',
    title: 'Transaksi saja',
    deleted: 'penjualan, transfer, mutasi, pengeluaran, uang pemilik; saldo dompet jadi 0',
    kept: 'produk & stok, dompet, pengaturan',
  },
  {
    mode: 'stock',
    title: 'Transaksi + stok produk',
    deleted: 'semua di atas + stok & jumlah terjual jadi 0',
    kept: 'daftar produk, dompet, pengaturan',
  },
  {
    mode: 'all',
    title: 'Semua data usaha',
    deleted: 'semua di atas + produk & dompet (Laci tunai tetap, saldo 0)',
    kept: 'akun, nama usaha, tarif, diskon, jenis pengeluaran',
  },
];

export function resetPlan(mode: ResetMode, d: ResetData): ResetPlan {
  const deletes = [
    ...d.sales.map((id) => `sales/${id}`),
    ...d.journal.map((id) => `journal/${id}`),
    ...d.summaries.map((id) => `dailySummary/${id}`),
  ];
  const updates: ResetPlan['updates'] = d.wallets.map((w) => ({ path: `wallets/${w.id}`, data: { balance: 0, opened: false } }));
  const after: string[] = [];
  if (mode === 'stock') {
    for (const p of d.products) {
      updates.push({ path: `products/${p.id}`, data: p.type === 'goods' ? { sold: 0, stock: 0 } : { sold: 0 } });
    }
  }
  if (mode === 'all') {
    deletes.push(...d.products.map((p) => `products/${p.id}`));
    after.push(...d.wallets.filter((w) => w.kind !== 'cash').map((w) => `wallets/${w.id}`));
  }
  return { deletes, updates, after };
}

export function resetSummary(mode: ResetMode, d: ResetData): string {
  const parts = [`${d.sales.length} penjualan`, `${d.journal.length} catatan mutasi`, `${d.summaries.length} ringkasan harian`];
  if (mode === 'all') {
    const gone = d.wallets.filter((w) => w.kind !== 'cash').length;
    parts.push(`${d.products.length} produk`, `${gone} dompet (Laci tunai tetap, saldo 0)`);
  } else {
    parts.push(`saldo ${d.wallets.length} dompet jadi 0`);
    if (mode === 'stock') parts.push(`stok ${d.products.length} produk jadi 0`);
  }
  return parts.join(', ');
}
