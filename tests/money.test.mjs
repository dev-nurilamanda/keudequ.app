import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanDigits, moneyField } from '../src/lib/money.ts';

// Video 42184 (frame 1039 & 1047): kotak sempat menampilkan "5088" / "50.8888" mentah sebelum
// menjadi "5.088" / "508.888". Penyebab: isi TextInput = teks BERTITIK, jadi setiap ketikan
// native menulis dulu, lalu JS menimpa dengan format → beda satu frame = berkedip.
// Syarat tanpa kedip: isi TextInput = persis yang diketik (angka mentah); titik hanya tampilan.
test('isi kotak = angka mentah yang diketik (tidak pernah ditimpa), titik hanya di tampilan', () => {
  let value = '';
  for (const key of '508888') {
    const native = moneyField(value).input + key; // yang ditulis Android ke kotak
    value = cleanDigits(native);
    assert.equal(moneyField(value).input, native, `kotak ditimpa setelah mengetik ${key}`);
  }
  assert.equal(moneyField(value).display, '508.888');
});

test('cleanDigits: buang non-angka & nol di depan, maks 10 digit', () => {
  assert.equal(cleanDigits('5.088'), '5088');
  assert.equal(cleanDigits('007'), '7');
  assert.equal(cleanDigits('0'), '0');
  assert.equal(cleanDigits('12345678901'), '1234567890');
  assert.equal(moneyField('').display, '');
});

// Foto 42230 (build #52): "20.000" tercetak menumpuk dengan "20000" di semua kotak uang.
// Warna teks 'transparent' pada TextInput diabaikan Android, jadi angka mentah ikut terlihat.
// Di bawah 1.000 tidak kelihatan karena mentah = tampilan (tanpa titik) dan menumpuk pas.
// Penjaga: kotak asli harus disembunyikan lewat opacity 0, bukan warna teks.
test('MoneyInput menyembunyikan kotak asli dengan opacity 0, bukan warna transparan', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/components/FormRow.tsx', import.meta.url), 'utf8');
  assert.match(src, /moneyInput:\s*\{[^}]*opacity:\s*0/);
  assert.doesNotMatch(src, /font\([^)]*'transparent'\)/);
});

// Video 42238 (build #53): kotak asli tak terlihat, tapi kursor ASLI-nya tetap ada dan pindah
// ke tempat jari mengetuk (frame 1330–1470: tiap ketukan berganti sorot/kursor). Kursor yang
// digambar selalu di ujung kanan, jadi angka bisa masuk/terhapus di tengah tanpa terlihat.
// Syarat: posisi kursor asli tidak berpengaruh — angka selalu ditambah/dihapus di ujung kanan.
import { applyMoneyEdit } from '../src/lib/money.ts';

test('ketikan masuk di ujung kanan walau kursor asli ada di tengah/awal', () => {
  const insertAt = (s, i, k) => s.slice(0, i) + k + s.slice(i);
  assert.equal(applyMoneyEdit('5800000', insertAt('5800000', 2, '1'), false), '58000001');
  assert.equal(applyMoneyEdit('5800000', insertAt('5800000', 0, '7'), false), '58000007');
  assert.equal(applyMoneyEdit('', '5', false), '5');
  assert.equal(applyMoneyEdit('0', '05', false), '5');
});

test('hapus selalu dari ujung kanan walau kursor asli di tengah', () => {
  // kursor asli setelah "58" → Android menghapus "8"
  assert.equal(applyMoneyEdit('5800000', '500000', false), '580000');
  assert.equal(applyMoneyEdit('5', '', false), '');
});

test('bila angka memang tersorot (pilihan asli), ketikan menggantinya', () => {
  assert.equal(applyMoneyEdit('58000', '8', true), '8');
  assert.equal(applyMoneyEdit('58000', '', true), '');
});

test('tempel teks lain → ambil angkanya saja', () => {
  assert.equal(applyMoneyEdit('12', 'Rp 25.000', false), '25000');
});
