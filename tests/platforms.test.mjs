import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPlatform, platformKey } from '../src/lib/platforms.ts';
import { saleLines, validateWallet, walletRenames } from '../src/lib/wallets.ts';

const w = (id, name, kind, extra = {}) => ({ id, name, kind, payable: true, source: false, balance: 0, opened: true, active: true, order: 0, ...extra });

test('findPlatform: nama resmi dari tulisan yang beda-beda (huruf, spasi, tanpa singkatan)', () => {
  assert.equal(findPlatform('Dana')?.name, 'DANA');
  assert.equal(findPlatform('  gopay ')?.name, 'GoPay');
  assert.equal(findPlatform('Bank Syariah Indonesia')?.name, 'Bank Syariah Indonesia (BSI)');
  assert.equal(findPlatform('bsi')?.name, 'Bank Syariah Indonesia (BSI)');
  assert.equal(findPlatform('Bank Rakyat Indonesia')?.name, 'Bank Rakyat Indonesia (BRI)');
  // Ketat: nama lain yang hanya MENGANDUNG singkatan tidak diubah.
  assert.equal(findPlatform('BSI Kantor'), undefined);
  assert.equal(findPlatform('Digipos'), undefined);
});

test('walletRenames: hanya dompet bank/e-wallet yang tulisannya beda dari nama resmi', () => {
  const list = [w('cash', 'Laci tunai', 'cash'), w('dana', 'Dana', 'ewallet'), w('bsi', 'Bank Syariah Indonesia', 'bank'), w('dgp', 'Digipos', 'server'), w('bca', 'Bank Central Asia (BCA)', 'bank')];
  assert.deepEqual(walletRenames(list), [{ id: 'dana', name: 'DANA' }, { id: 'bsi', name: 'Bank Syariah Indonesia (BSI)' }]);
  // Jangan bentrok dengan dompet lain yang sudah memakai nama resmi.
  assert.deepEqual(walletRenames([w('a', 'Dana', 'ewallet'), w('b', 'DANA', 'ewallet')]), []);
});

test('sumber modal produk tetap cocok walau nama dompet dirapikan ("Bank Syariah Indonesia" → resmi)', () => {
  const wallets = [w('cash', 'Laci tunai', 'cash'), w('bsi', 'Bank Syariah Indonesia (BSI)', 'bank', { source: true })];
  const lines = saleLines({ total: 12000, paymentMethod: 'cash', items: [{ cost: 10000, qty: 1, source: 'Bank Syariah Indonesia' }] }, wallets);
  assert.ok(lines.some((l) => l.acc === 'w:bsi' && l.amt === -10000));
  assert.equal(platformKey('BSI'), platformKey('bank syariah indonesia'));
});

test('validateWallet: "Dana" ditolak bila "DANA" sudah ada (tulisan beda, platform sama)', () => {
  assert.equal(validateWallet({ name: 'bsi' }, [w('x', 'Bank Syariah Indonesia (BSI)', 'bank')]), 'Dompet "Bank Syariah Indonesia (BSI)" sudah ada.');
});
