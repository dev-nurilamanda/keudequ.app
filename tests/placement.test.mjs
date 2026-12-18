import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EDGE, GAP, MENU_ADD, MENU_PAD, MENU_ROW, placeMenu } from '../src/lib/placement.ts';

/** Batas atas & bawah menu di dalam wadah. */
const span = (p, boxH, withAdd) => {
  const h = p.listHeight + MENU_PAD + (withAdd ? MENU_ADD : 0);
  const top = 'top' in p ? p.top : boxH - p.bottom - h;
  return { top, bottom: top + h };
};

test('muat di bawah → dibuka di bawah baris, semua pilihan utuh', () => {
  const p = placeMenu(130, 186, 760, 3, false); // Jenis, tanpa keyboard
  assert.deepEqual(p, { top: 186 + GAP, listHeight: 3 * MENU_ROW });
});

test('tidak muat di bawah tapi muat di atas → dibuka di atas baris', () => {
  const p = placeMenu(300, 356, 470, 3, true); // Sumber modal, keyboard terbuka
  assert.ok('bottom' in p);
  const s = span(p, 470, true);
  assert.ok(s.bottom <= 300, 'tidak menutupi baris');
  assert.ok(s.top >= EDGE, 'tidak keluar layar');
});

test('gambar 4 Nuril: keyboard terbuka, Provider tidak muat di mana pun → dipendekkan, tetap di dalam layar', () => {
  const boxH = 470;
  const p = placeMenu(280, 336, boxH, 7, true);
  const s = span(p, boxH, true);
  assert.ok(s.top >= EDGE, `atas menu ${s.top} keluar layar`);
  assert.ok(s.bottom <= boxH - EDGE, 'bawah menu tertutup keyboard');
  assert.equal(p.listHeight % MENU_ROW, 0, 'tidak ada pilihan terpotong setengah');
  assert.ok(p.listHeight >= MENU_ROW);
});

test('pilihan banyak: maksimal 5 baris utuh, sisanya digulir', () => {
  const p = placeMenu(100, 156, 900, 11, true);
  assert.equal(p.listHeight, 5 * MENU_ROW);
});

test('keyboard muncul setelah menu dibuka → posisi dihitung ulang tetap muat', () => {
  const before = placeMenu(420, 476, 760, 3, true); // Sumber modal, di bawah
  assert.ok('top' in before);
  const after = placeMenu(420, 476, 480, 3, true); // keyboard muncul, wadah mengecil
  const s = span(after, 480, true);
  assert.ok(s.top >= EDGE && s.bottom <= 480 - EDGE);
});
