/**
 * Posisi menu pilihan di dalam wadah form — murni, mudah diuji.
 * Dihitung ulang setiap kali tinggi wadah berubah (keyboard muncul/hilang),
 * jadi menu tidak pernah keluar layar atau tertutup keyboard.
 */

export const MENU_ROW = 48;
/** Paling banyak baris yang tampil utuh sebelum daftar digulir. */
export const MENU_ROWS_MAX = 5;
/** Isian "… baru" + tombol + (48) dan jaraknya (8). */
export const MENU_ADD = 56;
/** Bantalan dalam menu: atas + bawah. */
export const MENU_PAD = 16;
/** Jarak menu dari baris & dari tepi wadah. */
export const GAP = 6;
export const EDGE = 8;

export type Placement = ({ top: number } | { bottom: number }) & { listHeight: number };

/**
 * @param rowTop    tepi atas baris yang diketuk, relatif ke wadah
 * @param rowBottom tepi bawah baris
 * @param boxH      tinggi wadah sekarang (mengecil saat keyboard muncul)
 * @param n         jumlah pilihan
 * @param withAdd   ada isian "… baru"
 */
export function placeMenu(rowTop: number, rowBottom: number, boxH: number, n: number, withAdd: boolean): Placement {
  const extra = MENU_PAD + (withAdd ? MENU_ADD : 0);
  const want = Math.min(n, MENU_ROWS_MAX) * MENU_ROW;
  const below = boxH - rowBottom - GAP - EDGE;
  const above = rowTop - GAP - EDGE;

  // Baris utuh saja (tidak ada pilihan terpotong setengah); minimal 1 baris.
  const fit = (space: number) => Math.max(MENU_ROW, Math.min(want, Math.floor((space - extra) / MENU_ROW) * MENU_ROW));

  if (want + extra <= below) return { top: rowBottom + GAP, listHeight: want };
  if (want + extra <= above) return { bottom: boxH - rowTop + GAP, listHeight: want };
  // Tidak muat utuh di mana pun: pakai sisi yang lebih lega, daftarnya dipendekkan (bisa digulir).
  return below >= above
    ? { top: rowBottom + GAP, listHeight: fit(below) }
    : { bottom: boxH - rowTop + GAP, listHeight: fit(above) };
}
