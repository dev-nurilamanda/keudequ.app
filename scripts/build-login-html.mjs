// Ubah assets/login/login.html → src/screens/loginHtml.ts (string untuk WebView).
// Jalankan setelah mengubah login.html:  node scripts/build-login-html.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync(new URL('../assets/login/login.html', import.meta.url), 'utf8');
writeFileSync(
  new URL('../src/screens/loginHtml.ts', import.meta.url),
  `// DIBUAT OTOMATIS dari assets/login/login.html — jangan diedit langsung.\n` +
    `// Ubah HTML-nya, lalu: node scripts/build-login-html.mjs\nexport const LOGIN_HTML = ${JSON.stringify(html)};\n`,
);
