const rupiah = new Intl.NumberFormat('id-ID');

/** 15000 → "15.000"; -2000 → "−2.000" (tanda minus asli, lebih jelas dari "-"). */
export function formatNumber(n: number) {
  const r = Math.round(n);
  return (r < 0 ? '−' : '') + rupiah.format(Math.abs(r));
}

/** 15000 → "Rp15.000" */
export function formatRupiah(n: number) {
  const r = Math.round(n);
  return (r < 0 ? '−' : '') + `Rp${rupiah.format(Math.abs(r))}`;
}

/** "Rp15.000" / "15.000" / "15000" → 15000. Hanya angka; hasil selalu bilangan bulat ≥ 0. */
export function parseRupiah(text: string) {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

/**
 * Stok gaya Indonesia: "1.000" = seribu, "1.000,5" = seribu setengah, "1,5" dan "1.5" = satu setengah.
 * Tulisan yang tidak bisa dibaca → NaN, supaya form menolaknya, bukan diam-diam menyimpan 0.
 */
export function parseQty(text: string) {
  const t = text.trim();
  if (!t) return NaN;
  const dotsAreThousands = t.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(t);
  return Number((dotsAreThousands ? t.replace(/\./g, '') : t).replace(',', '.'));
}

/** Kebalikan parseQty untuk isian form: 1.5 → "1,5" (titik akan terbaca sebagai ribuan). */
export const qtyText = (n: number) => String(n).replace('.', ',');
