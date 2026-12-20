import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discountOf, fromKey, pickKey, readDiscounts } from '../src/lib/discount.ts';

test('readDiscounts: bawaan bila kosong/rusak, unik, urut, bulat positif', () => {
  assert.deepEqual(readDiscounts(undefined), [1000, 2000]);
  assert.deepEqual(readDiscounts([3000, 1000, 1000, -5, 2.5, 'x']), [1000, 3000]);
  assert.deepEqual(readDiscounts([]), []);
});

test('discountOf: nominal dibatasi harga; Bebas admin = seluruh admin', () => {
  assert.equal(discountOf(null, 5000), 0);
  assert.equal(discountOf({ kind: 'amount', amount: 2000 }, 5000), 2000);
  assert.equal(discountOf({ kind: 'amount', amount: 2000 }, 1500), 1500);
  assert.equal(discountOf({ kind: 'admin' }, 5000), 5000);
});

test('pickKey/fromKey bolak-balik', () => {
  for (const p of [null, { kind: 'admin' }, { kind: 'amount', amount: 2000 }]) assert.deepEqual(fromKey(pickKey(p)), p);
});
