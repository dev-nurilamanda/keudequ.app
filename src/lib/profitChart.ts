export type DayNet = { day: string; net: number };
type Point = readonly [number, number];

/**
 * Hari yang tidak ada catatannya diisi 0 (kios tutup, untungnya memang 0), dari catatan pertama sampai terakhir,
 * terlama dulu. Tanpa ini dua hari yang berjauhan digambar seolah berurutan. Semua hari dalam satu bulan.
 */
export function fillDays(days: DayNet[]): DayNet[] {
  if (!days.length) return [];
  const net = new Map(days.map((d) => [d.day, d.net]));
  const keys = [...net.keys()].sort();
  const month = keys[0].slice(0, 8);
  const first = Number(keys[0].slice(8));
  const last = Number(keys[keys.length - 1].slice(8));
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const day = month + String(first + i).padStart(2, '0');
    return { day, net: net.get(day) ?? 0 };
  });
}

/**
 * Garis halus lewat semua titik (kubik monoton, Fritsch-Carlson), sebagai jalur SVG. Di antara dua hari garisnya
 * tidak pernah lebih tinggi atau lebih rendah dari kedua angkanya: tidak ada puncak atau rugi palsu.
 */
export function smoothPath(p: Point[]): string {
  const n = p.length;
  if (!n) return '';
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => {
    if (i === 0) return slope[0] ?? 0;
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const f = (v: number) => v.toFixed(2);
  let path = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    path += `C${f(p[i][0] + h)} ${f(p[i][1] + m[i] * h)} ${f(p[i + 1][0] - h)} ${f(p[i + 1][1] - m[i + 1] * h)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`;
  }
  return path;
}

/** Hari mana yang ditulis di bawah grafik: semua bila seminggu, selebihnya tiap 5 hari. Yang dipilih selalu ditulis. */
export function dayTicks(count: number, selected: number): number[] {
  const all = Array.from({ length: count }, (_, i) => i);
  if (count <= 7) return all;
  return all.filter((i) => i === selected || (i % 5 === 0 && Math.abs(i - selected) > 2));
}
