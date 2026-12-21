import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLabel, displayVersion, readChannel, versionReport } from '../src/lib/buildInfo.ts';

test('versi: build dari tag = rilis, build lain = uji, di komputer = dev', () => {
  assert.equal(readChannel('rilis', '70'), 'rilis');
  assert.equal(readChannel('uji', '65'), 'uji');
  assert.equal(readChannel(undefined, '65'), 'uji');
  assert.equal(readChannel('rilis', undefined), 'dev');
});

test('versi: label rilis polos, uji diberi akhiran -uji.<build>', () => {
  assert.equal(displayVersion({ version: '1.1.0', build: '70', channel: 'rilis' }), '1.1.0');
  assert.equal(displayVersion({ version: '1.1.0', build: '65', channel: 'uji' }), '1.1.0-uji.65');
  assert.equal(buildLabel({ version: '1.1.0', build: '65', commit: 'a1b2c3d', channel: 'uji' }), 'v1.1.0-uji.65 (build 65) · a1b2c3d');
  assert.equal(buildLabel({ version: '1.1.0', commit: 'dev', channel: 'dev' }), 'v1.1.0-dev · dev');
  assert.match(versionReport({ version: '1.0.0', build: '64', commit: '736e8c9', channel: 'rilis' }), /^KeudeQu v1\.0\.0 \(build 64\) · 736e8c9 · Rilis/);
});
