/** Profil pemilik usaha (diisi di Lainnya → Akun). Disimpan di dokumen usaha, diubah hanya oleh pemilik. */
export type OwnerProfile = { name: string; address: string };

export function readOwnerProfile(raw: unknown): OwnerProfile {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { name: typeof r.name === 'string' ? r.name : '', address: typeof r.address === 'string' ? r.address : '' };
}

export function cleanProfile(p: OwnerProfile): OwnerProfile {
  return {
    name: p.name.trim().replace(/\s+/g, ' ').slice(0, 60),
    address: p.address
      .split('\n')
      .map((l) => l.trim().replace(/\s+/g, ' '))
      .filter(Boolean)
      .join('\n')
      .slice(0, 200),
  };
}

/** Judul bagian akun: nama yang ditulis pemilik (identitas usaha), bukan nama Google — kecuali belum diisi. */
export const accountTitle = (p: OwnerProfile, googleName: string | null | undefined) => p.name || googleName || 'Akun';
