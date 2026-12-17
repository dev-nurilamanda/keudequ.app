// Pasang firestore.rules ke Firebase lewat Firebase Rules API.
// Dipakai CI (lihat .github/workflows/firestore-rules.yml). Tidak memakai `firebase deploy`
// karena CLI itu butuh izin Service Usage tambahan yang tidak dimiliki kunci Admin SDK.
//
// Env: GOOGLE_APPLICATION_CREDENTIALS (file kunci service account), PROJECT_ID.
import { readFileSync } from 'node:fs';
import { GoogleAuth } from 'google-auth-library';

const project = process.env.PROJECT_ID;
if (!project) throw new Error('PROJECT_ID kosong');

const source = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/firebase'] });
const client = await auth.getClient();
const base = `https://firebaserules.googleapis.com/v1/projects/${project}`;

async function call(method, url, data) {
  try {
    const res = await client.request({ method, url, data });
    return res.data;
  } catch (e) {
    const status = e.response?.status;
    const msg = e.response?.data?.error?.message ?? e.message;
    const err = new Error(`${method} ${url.replace(base, '')} → ${status}: ${msg}`);
    err.status = status;
    throw err;
  }
}

// 1) Buat ruleset baru (server juga memeriksa sintaks di sini).
const ruleset = await call('POST', `${base}/rulesets`, {
  source: { files: [{ name: 'firestore.rules', content: source }] },
});
console.log(`✔ ruleset dibuat: ${ruleset.name}`);

// 2) Arahkan rilis Firestore ke ruleset itu.
const releaseName = `projects/${project}/releases/cloud.firestore`;
try {
  await call('PATCH', `${base}/releases/cloud.firestore`, {
    release: { name: releaseName, rulesetName: ruleset.name },
  });
} catch (e) {
  if (e.status !== 404) throw e;
  await call('POST', `${base}/releases`, { name: releaseName, rulesetName: ruleset.name });
}
console.log(`✔ rules Firestore aktif di proyek ${project}`);
