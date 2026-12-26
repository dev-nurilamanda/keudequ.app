/** Avatar bawaan aplikasi (Akun → ketuk foto). '' = foto akun Google. Gambar sumber: docs/design/avatar. */
export const AVATARS = ['poni', 'headphone', 'topi', 'kacamata', 'hijab', 'kuncir', 'kupluk', 'ikal', 'kucing', 'robot', 'toko'] as const;
export type AvatarId = (typeof AVATARS)[number];

/** Nama yang tidak dikenal (mis. avatar yang sudah dihapus) kembali ke foto Google. */
export const readAvatar = (raw: unknown): AvatarId | '' => AVATARS.find((a) => a === raw) ?? '';
