import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alarmAt, alarmTimes, byDue, dueState, readNote } from '../src/lib/notes.ts';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const note = (o = {}) => ({ id: 'a', text: 'Kembalian', at: at(28, 17), due: '2026-12-29', doneAt: 0, ...o });

test('notifikasi jam 13.00 pada tanggal berakhir', () => {
  assert.equal(alarmAt(note()), at(29, 13));
});

test('berakhir hari yang sama: dicatat setelah 13.00 → 20.00; setelah 20.00 → tidak ada', () => {
  assert.equal(alarmAt(note({ due: '2026-12-28', at: at(28, 9) })), at(28, 13));
  assert.equal(alarmAt(note({ due: '2026-12-28' })), at(28, 20));
  assert.equal(alarmAt(note({ due: '2026-12-28', at: at(28, 21) })), null);
});

test('beberapa catatan di jam yang sama = satu notifikasi, urut waktu', () => {
  const list = [note({ due: '2026-12-31' }), note(), note({ id: 'b' }), note({ due: '2026-12-28', at: at(28, 21) })];
  assert.deepEqual(alarmTimes(list), [at(29, 13), at(31, 13)]);
  assert.deepEqual(alarmTimes([]), []);
});

test('lewat, hari ini, nanti; yang terdekat di atas', () => {
  assert.equal(dueState('2026-12-27', '2026-12-28'), 'late');
  assert.equal(dueState('2026-12-28', '2026-12-28'), 'today');
  assert.equal(dueState('2027-01-01', '2026-12-28'), 'later');
  assert.deepEqual([note({ id: 'x', due: '2027-01-01' }), note({ id: 'y' })].sort(byDue).map((n) => n.id), ['y', 'x']);
});

test('data rusak tidak ditampilkan', () => {
  assert.equal(readNote('a', null), null);
  assert.equal(readNote('a', { text: 'x', at: 1, due: 'besok' }), null);
  assert.deepEqual(readNote('a', { text: 'x', at: 1, due: '2026-12-29' }), { id: 'a', text: 'x', at: 1, due: '2026-12-29', doneAt: 0 });
});
