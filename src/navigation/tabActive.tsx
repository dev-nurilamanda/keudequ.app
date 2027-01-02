import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';

/**
 * Tab tetap ter-mount setelah pertama dibuka (slide halus, Nuril 21 Des). Layar yang mendaftarkan
 * tombol kembali HP memakai ini supaya hanya tab yang sedang terlihat yang menanggapinya.
 */
export const TabActive = createContext(true);
export const useTabActive = () => useContext(TabActive);

/** Diisi TabPage: menutup menu tab selama halaman dalam tab itu terbuka. */
export const HideTabBar = createContext<(on: boolean) => void>(() => undefined);
const InSub = createContext(false);
export const useInSubPage = () => useContext(InSub);

/** Halaman di dalam sebuah tab (Laporan, mutasi dompet): menu tab menyingkir supaya layar lega (Nuril 2 Jan). */
export function SubPage({ children }: { children: ReactNode }) {
  const hide = useContext(HideTabBar);
  useLayoutEffect(() => {
    hide(true);
    return () => hide(false);
  }, [hide]);
  return <InSub.Provider value={true}>{children}</InSub.Provider>;
}
