/**
 * Versi semantik (keputusan Nuril, 21 Des): MAJOR.MINOR.PATCH di app.json.
 *  - PATCH = perbaikan bug, MINOR = fitur baru, MAJOR = perubahan data besar.
 *  - Build dari tag `v<versi>` = RILIS ("1.1.0"); build lain = UJI ("1.1.0-uji.65"),
 *    yaitu APK percobaan menuju versi itu, belum diresmikan.
 */
export type Channel = 'rilis' | 'uji' | 'dev';

export type BuildInfo = {
  version: string;
  /** Nomor run "Build Android" di GitHub Actions. */
  build?: string;
  /** Commit 7 karakter ("kode versi"). */
  commit: string;
  builtAt?: number;
  channel: Channel;
};

export function readChannel(raw: string | undefined, build: string | undefined): Channel {
  if (!build) return 'dev';
  return raw === 'rilis' ? 'rilis' : 'uji';
}

/** "1.1.0" (rilis) · "1.1.0-uji.65" (uji) · "1.1.0-dev" (di komputer). */
export function displayVersion(b: Pick<BuildInfo, 'version' | 'build' | 'channel'>) {
  if (b.channel === 'rilis') return b.version;
  if (b.channel === 'uji') return `${b.version}-uji.${b.build}`;
  return `${b.version}-dev`;
}

/** Label pendek di bawah Lainnya & login, dan isi "Salin info versi". */
export function buildLabel(b: BuildInfo) {
  return `v${displayVersion(b)}${b.build ? ` (build ${b.build})` : ''} · ${b.commit}`;
}

const DATE = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });

/** "21 Des 2026, 19.40" */
export function formatBuiltAt(ms: number | undefined) {
  if (!ms) return '—';
  const d = new Date(ms);
  return `${DATE.format(d)}, ${TIME.format(d)}`;
}

/** Teks untuk laporan bug: satu baris, mudah ditempel ke chat. */
export function versionReport(b: BuildInfo, appName = 'KeudeQu') {
  return `${appName} ${buildLabel(b)} · ${b.channel === 'rilis' ? 'Rilis' : b.channel === 'uji' ? 'Uji' : 'Dev'} · dibuat ${formatBuiltAt(b.builtAt)}`;
}
