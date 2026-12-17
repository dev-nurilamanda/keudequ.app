const rupiah = new Intl.NumberFormat('id-ID');

/** 15000 → "Rp15.000" */
export function formatRupiah(n: number) {
  return `Rp${rupiah.format(Math.round(n))}`;
}

/** "Rp15.000" / "15.000" / "15000" → 15000. Hanya angka; hasil selalu bilangan bulat ≥ 0. */
export function parseRupiah(text: string) {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

/** "12,5" / "12.5" / "-3" → angka; mengizinkan desimal untuk stok (mis. 1,5 kg). */
export function parseQty(text: string) {
  const n = Number(text.replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
