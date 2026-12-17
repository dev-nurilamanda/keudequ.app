import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebViewBase, { type WebViewMessageEvent } from 'react-native-webview';
import type { AndroidWebViewProps } from 'react-native-webview/lib/WebViewTypes';
import { colors } from '../theme';
import { LOGIN_HTML } from './loginHtml';

type WebViewHandle = { injectJavaScript: (js: string) => void };
// Tipe bawaan pustaka (props iOS ∩ Android ∩ Windows) menjadi `never` di TypeScript 6 → pakai props Android.
const WebView = WebViewBase as unknown as ComponentType<AndroidWebViewProps & { ref?: Ref<WebViewHandle> }>;

/** Hasil login yang dimengerti halaman HTML (lihat window.__result di assets/login/login.html). */
export type LoginResult = 'success' | 'cancelled' | 'offline' | 'error';

type Props = {
  /** Jalankan login Google; kembalikan hasilnya untuk animasi & pesan di halaman. */
  onLogin: () => Promise<LoginResult>;
  buildLabel: string;
};

/**
 * Halaman masuk = desain Nuril (docs/brand/login-desain-nuril.html), dijalankan apa adanya
 * di WebView supaya animasi canvas-nya (garis Q, tenda, air) sama persis dengan desain.
 * Tombol Google di HTML → pesan 'login' → login asli di sini → hasil dikirim balik.
 */
export function LoginScreen({ onLogin, buildLabel }: Props) {
  const insets = useSafeAreaInsets();
  const web = useRef<WebViewHandle>(null);
  // Animasi dimulai gelap lalu menjadi mint: ikon status bar ikut menyesuaikan.
  const [theme, setTheme] = useState<'ink' | 'mint'>('ink');

  // Hanya label build (untuk laporan bug). Keterangan penyimpanan data ada di kebijakan privasi (backlog).
  const legal = buildLabel;
  // Dokumen belum ada saat skrip ini jalan → titipkan nilainya; halaman memakainya saat dimuat.
  const setup = `window.__SA = { top: ${insets.top}, bottom: ${insets.bottom} }; true;`;

  // Tutup splash lalu mulai animasi — sekali saja (tanda 'ready', atau cadangan 4 detik).
  const begun = useRef(false);
  const begin = () => {
    if (begun.current) return;
    begun.current = true;
    SplashScreen.hideAsync()
      .catch(() => undefined)
      .finally(() => web.current?.injectJavaScript('window.__start && window.__start(); true;'));
  };
  useEffect(() => {
    const id = setTimeout(begin, 4000);
    return () => clearTimeout(id);
  }, []);

  const onMessage = async (e: WebViewMessageEvent) => {
    const msg = e.nativeEvent.data;
    if (msg === 'ready') return begin();
    if (msg === 'theme:mint' || msg === 'theme:ink') return setTheme(msg === 'theme:mint' ? 'mint' : 'ink');
    if (msg !== 'login') return;
    const result = await onLogin();
    web.current?.injectJavaScript(`window.__result(${JSON.stringify(result)}); true;`);
  };

  return (
    <View style={styles.root}>
      <StatusBar style={theme === 'mint' ? 'dark' : 'light'} />
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html: LOGIN_HTML }}
        injectedJavaScriptBeforeContentLoaded={setup}
        injectedJavaScript={`window.__legal(${JSON.stringify(legal)}); true;`}
        onMessage={onMessage}
        style={styles.web}
        // Tanpa ini, WebView sempat berkedip putih sebelum halaman gelap tampil.
        containerStyle={styles.root}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        javaScriptEnabled
        // Halaman tidak memuat apa pun dari internet; tautan luar tidak dibuka di dalam aplikasi.
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('data:')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  web: { flex: 1, backgroundColor: colors.ink },
});
