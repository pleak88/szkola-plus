import assert from 'node:assert/strict';
import test from 'node:test';

import type { Lesson } from './librus/parse.ts';
import { abbr, lastBells, look, unexcused, moment, openDay, testFor } from './plan.ts';

const l = (from: string, to: string, subject: string, extra: Partial<Lesson> = {}): Lesson => ({ no: 1, from, to, subject, teacher: '', room: '', canceled: false, substitution: false, note: '', was: '', ...extra });
const day = [l('08:00', '08:45', 'Matematyka'), l('08:55', '09:40', 'Muzyka', { canceled: true }), l('09:50', '10:35', 'Język polski')];

test('the clock inside the day: lesson, break, before and after', () => {
  assert.deepEqual(moment(day, 8 * 60 + 15), { kind: 'lesson', index: 0, part: 1 / 3, left: 30 });
  // A cancelled lesson is part of the break around it.
  const gap = moment(day, 9 * 60 + 40);
  assert.deepEqual([gap.kind, gap.kind === 'break' && gap.index, gap.kind === 'break' && gap.left], ['break', 2, 10]);
  assert.equal(moment(day, 7 * 60 + 30).kind, 'break');
  assert.equal(moment(day, 6 * 60).kind, 'none');
  assert.equal(moment(day, 10 * 60 + 35).kind, 'none');
});

test('the plan opens on today until the last lesson ends, then on the next school day', () => {
  const tt = { '2026-12-21': day, '2026-12-22': [], '2026-12-23': day };
  assert.equal(openDay(tt, '2026-12-21', '10:00'), '2026-12-21');
  assert.equal(openDay(tt, '2026-12-21', '10:35'), '2026-12-23');
});

test('a test is tied to its lesson; languages share an icon family', () => {
  const ev = { id: 1, date: '2026-12-21', timeFrom: '09:50:00', subject: 'Język polski', category: 'Sprawdzian', content: '' };
  assert.equal(testFor(day[2], day, [ev], '2026-12-21'), ev);
  assert.equal(testFor(day[0], day, [ev], '2026-12-21'), undefined);
  assert.equal(look('Język polski').icon.startsWith('chatbubble'), true);
  assert.equal(look('Język angielski').icon.startsWith('chatbubble'), true);
  assert.deepEqual([look('SS-PS').icon, look('ss ps').icon, look('Fizyka').icon], ['volleyball', 'volleyball', 'magnet-outline']);
  assert.deepEqual([abbr('Język angielski'), abbr('Wychowanie fizyczne'), abbr('Matematyka')], ['Angielski', 'WF', 'Matema.']);
});

test('the last bell of a day skips canceled lessons and empty days', () => {
  const at = (to: string, canceled = false) => ({ to, canceled }) as Lesson;
  assert.deepEqual(lastBells({ '2026-12-23': [at('09:35'), at('12:25'), at('13:25', true)], '2026-12-22': [at('14:25'), at('08:45')], '2026-12-24': [at('08:45', true)] }), [
    { date: '2026-12-22', to: '14:25' },
    { date: '2026-12-23', to: '12:25' },
  ]);
});

test('only unexcused absences and late arrivals count', () => {
  const types = ['Nieobecność', 'Nieobecność nieusprawiedliwiona', 'Nieobecność nieuspr.', 'Spóźnienie', 'Nieobecność usprawiedliwiona', 'Nieobecność uspr.', 'nieobecność us', 'Zwolnienie', 'Obecność'];
  assert.deepEqual(types.map(unexcused), [true, true, true, true, false, false, false, false, false]);
});
