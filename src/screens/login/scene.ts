/**
 * Animasi halaman masuk, digambar dengan Skia (GPU) di thread UI.
 * Terjemahan langsung dari canvas di desain Nuril (docs/brand/login-desain-nuril.html):
 * kerangka logo (sama dengan splash Android), tenda jatuh, air mengisi badan, ombak menyapu ke mint, logo pindah ke tempatnya.
 *
 * Semua fungsi di sini adalah worklet: berjalan per frame tanpa menunggu thread JavaScript,
 * jadi animasi tetap mulus walau aplikasi sedang sibuk menyala.
 */
import { ClipOp, Skia, TileMode, type SkCanvas, type SkPath } from '@shopify/react-native-skia';

export const C = {
  ink: '#101418',
  mint: '#3DDC97',
  deep: '#22B579',
  ghost: '#2F3942',
  ghostOnMint: '#2BC081',
  tide: '#33CF8B',
  leaf: '#0B6B45',
} as const;

/** Waktu dalam detik: [mulai, lama]. Mulai dari `start`: kerangka logonya sudah digambar splash Android. */
export const T = {
  start: 0.75,
  grow: [0.75, 0.9],
  roof: [0.8, 0.7],
  fill: [0.95, 1.2],
  wave: [2.0, 1.15],
  move: [2.65, 0.9],
  ui: 3.0,
  end: 3.8,
} as const;

type Span = readonly [number, number];

export const clamp = (x: number) => {
  'worklet';
  return Math.min(1, Math.max(0, x));
};
export const mix = (a: number, b: number, k: number) => {
  'worklet';
  return a + (b - a) * k;
};
export const at = (span: Span, t: number) => {
  'worklet';
  return clamp((t - span[0]) / span[1]);
};

/** Sama dengan cubic-bezier() di CSS. */
export const bezier = (a: number, b: number, c: number, d: number, x: number) => {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 18; i++) {
    t = (lo + hi) / 2;
    const v = 3 * a * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + t ** 3;
    if (v < x) lo = t;
    else hi = t;
  }
  return 3 * b * t * (1 - t) ** 2 + 3 * d * t * t * (1 - t) + t ** 3;
};
const eRoof = (x: number) => {
  'worklet';
  return bezier(0.3, 1.35, 0.5, 1, x);
};
const eFill = (x: number) => {
  'worklet';
  return bezier(0.45, 0.05, 0.45, 1, x);
};
const eWave = (x: number) => {
  'worklet';
  return bezier(0.5, 0.05, 0.4, 1, x);
};
export const eMove = (x: number) => {
  'worklet';
  return bezier(0.5, 0, 0.1, 1, x);
};
/** Teks & tombol naik (CSS: transform .8s cubic-bezier(.22,1,.36,1)). */
export const eRise = (x: number) => {
  'worklet';
  return bezier(0.22, 1, 0.36, 1, x);
};

/**
 * Lebar logo di splash Android (dp), supaya logo tidak melompat saat animasi mengambil alih. Harus sama dengan
 * assets/splash-icon.png: gambar 200 dp (imageWidth di app.json) berisi badan logo warna `ghost`, titik (512, 498)
 * di tengah, skala SPLASH_LOGO / 664. Android memotongnya jadi lingkaran 192 dp: badan logo muat, tendanya tidak.
 */
export const SPLASH_LOGO = 180;

export type LogoPaths = {
  body: SkPath;
  strips: readonly (readonly [number, string, SkPath])[];
};

/** Posisi & lebar logo (titik tengah). */
export type Box = { x: number; y: number; w: number };

export type Scene = {
  /** Waktu animasi (detik). */
  t: number;
  W: number;
  H: number;
  /** Tempat logo setelah animasi (di atas judul). */
  home: Box;
  /** Garis air tenang di bawah, tepat di atas tombol. */
  tide: number;
  /** Isi air di logo: 0 kosong, 1 penuh. */
  level: number;
  slosh: number;
  /** Tanpa gerak (pengaturan "kurangi animasi"). */
  still: boolean;
};

const fill = (color: string) => {
  'worklet';
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
};

/** Permukaan air: dua gelombang dengan arah berlawanan. */
const water = (x0: number, x1: number, y: number, amp: number, len: number, t: number, bottom: number, shift = 0) => {
  'worklet';
  const path = Skia.PathBuilder.Make();
  path.moveTo(x0, bottom);
  const step = (x1 - x0) / 64;
  for (let x = x0; x <= x1 + 0.01; x += step) {
    const s1 = Math.sin((x / len) * 6.283 + t * 4.2 + shift) * 0.7;
    const s2 = Math.sin((x / len) * 10.2 - t * 3.1 + shift * 2) * 0.3;
    path.lineTo(x, y + amp * (s1 + s2));
  }
  path.lineTo(x1, bottom);
  path.close();
  return path.detach();
};

type LogoStyle = { level: number; slosh: number; empty: string; full: string; back: string };

const logo = (canvas: SkCanvas, paths: LogoPaths, p: Box, t: number, o: LogoStyle) => {
  'worklet';
  const k = p.w / 664;
  canvas.save();
  canvas.translate(p.x, p.y);
  canvas.scale(k, k);
  canvas.translate(-512, -498);

  canvas.save();
  // Badan sedikit tertekan saat menahan tenda yang jatuh.
  const s = 1 - 0.022 * Math.sin(Math.PI * clamp((t - 0.3 - T.roof[0]) / 0.6));
  canvas.translate(0, 800);
  canvas.scale(1, s);
  canvas.translate(0, -800);
  canvas.clipPath(paths.body, ClipOp.Intersect, true);
  if (o.level < 1) canvas.drawPath(paths.body, fill(o.empty));
  if (o.level >= 1) {
    canvas.drawRect(Skia.XYWHRect(200, 300, 624, 540), fill(o.full));
  } else if (o.level > 0) {
    const y = mix(840, 310, o.level);
    canvas.drawPath(water(230, 794, y - 10, o.slosh * 1.15, 430, t * 0.85, 840, 2.1), fill(o.back));
    canvas.drawPath(water(230, 794, y, o.slosh, 470, t, 840), fill(o.full));
  }
  canvas.restore();

  for (const [d, color, path] of paths.strips) {
    const y = eRoof(clamp((t - T.roof[0] - d * 0.06) / T.roof[1]));
    if (y <= 0) continue;
    canvas.save();
    canvas.translate(0, 196);
    canvas.scale(1, y);
    canvas.translate(0, -196);
    canvas.drawPath(path, fill(color));
    canvas.restore();
  }
  canvas.restore();
};

/** Satu frame utuh. */
export const drawScene = (canvas: SkCanvas, paths: LogoPaths, f: Scene) => {
  'worklet';
  const { t, W, H, home } = f;
  const big: Box = { x: W / 2, y: H / 2, w: Math.min(W * 0.58, H * 0.36, 290) };
  const m = eMove(at(T.move, t));
  const w0 = mix(SPLASH_LOGO, big.w, eMove(at(T.grow, t)));
  const p: Box = { x: mix(big.x, home.x, m), y: mix(big.y, home.y, m), w: mix(w0, home.w, m) };
  const w = eWave(at(T.wave, t));

  if (w < 1) {
    // Babak gelap: kerangka logo, tenda, air mint mengisi.
    canvas.drawRect(Skia.XYWHRect(0, 0, W, H), fill(C.ink));
    const fl = at(T.fill, t);
    logo(canvas, paths, p, t, {
      level: eFill(fl),
      slosh: 24 * (1 - fl * 0.6),
      empty: C.ghost,
      full: C.mint,
      back: C.deep,
    });
  }
  if (w > 0) {
    // Ombak menyapu; babak terang ada di dalamnya.
    const amp = Math.min(34, H * 0.04) * (1 - w * 0.35);
    const y = mix(H + amp * 2, -amp * 3, w);
    const len = Math.max(W * 1.15, 420);
    canvas.save();
    if (w < 1) {
      canvas.drawPath(water(0, W, y - amp * 1.1, amp, len * 0.9, t * 0.9, H, 1.7), fill(C.deep));
      canvas.clipPath(water(0, W, y, amp, len, t, H), ClipOp.Intersect, true);
    }
    canvas.drawRect(Skia.XYWHRect(0, 0, W, H), fill(C.mint));
    const calm = eMove(clamp((t - T.ui) / 1.6));
    if (calm > 0) {
      const tw = water(0, W, mix(H + 40, f.tide, calm), 11, Math.max(W * 1.3, 500), f.still ? 0 : t * 0.22, H, 0.6);
      canvas.drawPath(tw, fill(C.tide));
    }
    logo(canvas, paths, p, t, {
      level: f.level,
      slosh: f.still ? 0 : f.slosh,
      empty: C.ghostOnMint,
      full: C.ink,
      back: C.leaf,
    });
    canvas.restore();
  }
};

/** Air di logo saat menunggu Google: turun-naik; selain itu penuh. Dipanggil tiap frame. */
export const stepWater = (level: number, slosh: number, busy: boolean, t: number, dt: number) => {
  'worklet';
  const goal = busy ? 0.5 + 0.13 * Math.sin(t * 2.1) : 1.04;
  return {
    level: level + (goal - level) * (1 - Math.exp(-dt * (busy ? 3.2 : 4.5))),
    slosh: slosh + ((busy ? 26 : 14) - slosh) * (1 - Math.exp(-dt * 4)),
  };
};

/**
 * Layar pembuka saat sudah login: babak gelap halaman masuk saja, dipercepat. Kerangka logo sudah tampil sejak
 * splash; tenda jatuh, mint mengisi, cahaya hijau naik dari bawah, nama muncul huruf demi huruf (Nuril 29 Des).
 */
const INTRO_SPEED = 1.45;
/** Detik. Cahaya selesai naik = semuanya selesai. */
export const INTRO_END = 1.15;

/** Gradasi cahaya dari tepi bawah: [letak, kuat, warna]. */
const GLOW: readonly (readonly [number, number, string])[] = [
  [0, 1, '61,220,151'],
  [0.12, 0.86, '57,215,147'],
  [0.28, 0.6, '50,204,139'],
  [0.45, 0.36, '44,195,132'],
  [0.62, 0.18, '39,188,126'],
  [0.8, 0.06, '36,183,123'],
  [1, 0, '34,181,121'],
];

const glow = (canvas: SkCanvas, k: number, W: number, H: number) => {
  'worklet';
  if (k <= 0) return;
  const e = bezier(0.3, 0.1, 0.2, 1, k);
  const strong = 0.62 * Math.min(1, e * 2.2);
  const paint = Skia.Paint();
  paint.setDither(true); // tanpa ini gradasi gelap terlihat bertingkat
  paint.setShader(
    Skia.Shader.MakeLinearGradient(
      Skia.Point(0, H),
      Skia.Point(0, H - Math.max(1, H * 1.18 * e)),
      GLOW.map(([, a, rgb]) => Skia.Color(`rgba(${rgb},${(a * strong).toFixed(4)})`)),
      GLOW.map(([pos]) => pos),
      TileMode.Clamp,
    ),
  );
  canvas.drawRect(Skia.XYWHRect(0, 0, W, H), paint);
};

/** Nama di bawah logo: tiap huruf mekar dari titik bulat, berurutan seperti diketik. */
const typeName = (canvas: SkCanvas, name: LogoName, t: number, x: number, y: number) => {
  'worklet';
  const mid = 11; // tengah huruf di atas garis dasar
  name.forEach(([cx, path], i) => {
    const u = clamp((t - 0.2 - i * 0.085) / 0.26);
    if (u <= 0) return;
    const grown = clamp((u - 0.3) / 0.7);
    if (grown < 1) {
      const dot = fill(C.mint);
      dot.setAlphaf(1 - clamp((u - 0.45) / 0.4));
      canvas.drawCircle(x + cx, y - mid, mix(1, 8, Math.sin((clamp(u / 0.45) * Math.PI) / 2)), dot);
    }
    if (grown <= 0) return;
    const back = grown - 1;
    const s = 1 + 2.2 * back ** 3 + 1.2 * back ** 2; // sedikit melewati ukurannya, lalu kembali
    const ink = fill('#FFFFFF');
    ink.setAlphaf(grown);
    canvas.save();
    canvas.translate(x + cx, y - mid);
    canvas.scale(s, s);
    canvas.translate(0, mid);
    canvas.drawPath(path, ink);
    canvas.restore();
  });
};

export type LogoName = readonly (readonly [number, SkPath])[];

export const drawIntro = (canvas: SkCanvas, paths: LogoPaths, name: LogoName, t: number, W: number, H: number) => {
  'worklet';
  const tt = T.start + t * INTRO_SPEED;
  canvas.drawRect(Skia.XYWHRect(0, 0, W, H), fill(C.ink));
  glow(canvas, clamp(t / INTRO_END), W, H);
  const fl = at(T.fill, tt);
  logo(canvas, paths, { x: W / 2, y: H / 2, w: SPLASH_LOGO }, tt, {
    level: eFill(fl),
    slosh: 24 * (1 - fl * 0.6),
    empty: C.ghost,
    full: C.mint,
    back: C.deep,
  });
  typeName(canvas, name, t, W / 2, H / 2 + 131);
};
