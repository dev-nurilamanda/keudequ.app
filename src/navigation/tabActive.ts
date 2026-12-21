import { createContext, useContext } from 'react';

/**
 * Tab tetap ter-mount setelah pertama dibuka (slide halus, Nuril 21 Des). Layar yang mendaftarkan
 * tombol kembali HP memakai ini supaya hanya tab yang sedang terlihat yang menanggapinya.
 */
export const TabActive = createContext(true);
export const useTabActive = () => useContext(TabActive);
