/** Titik sentuh di layar (dp). */
export type Point = { x: number; y: number };

/** Bergeser lebih dari ini (dp, kira-kira 1,5 mm) = menggeser, bukan mengetuk. Ketukan cepat tidak terbaca? Longgarkan ini. */
export const TAP_SLOP = 10;

/** `from`/`to` kosong = bukan sentuhan jari (mis. TalkBack), selalu dihitung ketukan. */
export function isTap(from: Point | null, to: Point | null): boolean {
  if (!from || !to) return true;
  return Math.hypot(to.x - from.x, to.y - from.y) <= TAP_SLOP;
}
