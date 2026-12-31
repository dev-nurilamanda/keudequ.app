import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { Alert } from 'react-native';
import { parseHeld, pruneHeld, type Held } from './calculator';
import { dayKey } from './day';
import { useEvent } from './useEvent';

const name = (bizId: string) => `belum-dicatat-${bizId}.json`;

function load(bizId: string): Held[] {
  try {
    const file = new File(Paths.document, name(bizId));
    return file.exists ? pruneHeld(parseHeld(file.textSync()), dayKey()) : [];
  } catch {
    return [];
  }
}

/** Ditulis ke berkas sementara dulu: aplikasi yang mati di tengah tidak merusak daftar lama. */
function store(bizId: string, list: Held[]) {
  const temp = new File(Paths.document, `${name(bizId)}.tmp`);
  temp.create({ overwrite: true });
  temp.writeSync(JSON.stringify(list));
  temp.moveSync(new File(Paths.document, name(bizId)), { overwrite: true });
}

/** Daftar "Belum dicatat": hanya di HP ini, tidak ke server, tidak dihitung di laporan mana pun. */
export function useHeld(bizId: string) {
  const [list, setList] = useState(() => load(bizId));
  const save = (next: Held[]) => {
    const kept = pruneHeld(next, dayKey());
    setList(kept);
    try {
      store(bizId, kept);
    } catch {
      Alert.alert('Daftar "Belum dicatat" gagal disimpan', 'Daftarnya masih terlihat sekarang, tapi bisa hilang kalau aplikasi ditutup. Catat dulu penjualannya.');
    }
  };
  const add = useEvent((h: Held) => save([h, ...list]));
  const done = useEvent((id: string) => save(list.map((h) => (h.id === id ? { ...h, done: dayKey() } : h))));
  const remove = useEvent((id: string) => save(list.filter((h) => h.id !== id)));
  return { list, add, done, remove };
}
