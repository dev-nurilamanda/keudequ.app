import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountTitle, cleanProfile, readOwnerProfile } from '../src/lib/profile.ts';

test('profil pemilik dari dokumen usaha: kosong/rusak → string kosong', () => {
  assert.deepEqual(readOwnerProfile(undefined), { name: '', address: '' });
  assert.deepEqual(readOwnerProfile({ name: 5, address: 'Jl. A' }), { name: '', address: 'Jl. A' });
});

test('simpan: rapikan spasi, batasi panjang (nama 60, alamat 200)', () => {
  assert.deepEqual(cleanProfile({ name: '  Nuril   Amanda ', address: ' Jl. Merdeka 12\n\n\nKec. X ' }), { name: 'Nuril Amanda', address: 'Jl. Merdeka 12\nKec. X' });
  assert.equal(cleanProfile({ name: 'a'.repeat(80), address: '' }).name.length, 60);
  assert.equal(cleanProfile({ name: '', address: 'b'.repeat(300) }).address.length, 200);
});

test('judul bagian akun: nama tulisan pemilik dulu, lalu nama Google, lalu "Akun"', () => {
  assert.equal(accountTitle({ name: 'Nuril Amanda', address: '' }, 'Nama Google'), 'Nuril Amanda');
  assert.equal(accountTitle({ name: '', address: '' }, 'Nama Google'), 'Nama Google');
  assert.equal(accountTitle({ name: '', address: '' }, null), 'Akun');
});
