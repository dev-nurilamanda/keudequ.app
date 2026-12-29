import { useCallback, useLayoutEffect, useRef } from 'react';

/** Fungsi yang tidak pernah berganti, tapi selalu menjalankan isi terbaru. Hanya untuk tombol/kejadian, bukan saat menggambar. */
export function useEvent<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}
