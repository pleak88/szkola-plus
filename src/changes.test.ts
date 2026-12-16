// Run: node --test src/changes.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes } from './changes.ts';

const titles = { grade: 'G', message: 'M', notice: 'N', event: 'E' };
const base = (): any => ({
  grades: [{ id: 1, subject: 'Matematyka', value: '5' }],
  messages: { available: true, unread: 0, inbox: [{ id: 'a', sender: 'Jan', topic: 'Stare', read: true }] },
  notices: [{ id: 'n1', subject: 'Zebranie' }],
  events: [],
});

test('nothing new, no notifications', () => {
  assert.deepEqual(changes(base(), base(), titles), []);
});

test('new grade, unread message, notice and test are announced; a read message is not', () => {
  const next = base();
  next.grades.push({ id: 2, subject: 'Historia', value: '4+' });
  next.messages.inbox.push({ id: 'b', sender: 'Anna', topic: 'Wycieczka', read: false }, { id: 'c', sender: 'X', topic: 'Y', read: true });
  next.notices.push({ id: 'n2', subject: 'Ferie' });
  next.events.push({ id: 'e1', subject: 'Geografia', category: 'Kartkówka', date: '2026-12-22' });
  assert.deepEqual(changes(base(), next, titles), [
    { title: 'G', body: 'Historia: 4+' },
    { title: 'M', body: 'Anna: Wycieczka' },
    { title: 'N', body: 'Ferie' },
    { title: 'E', body: 'Geografia · 2026-12-22' },
  ]);
});

test('many new items of one kind collapse into one count', () => {
  const next = base();
  for (let id = 10; id < 15; id++) next.grades.push({ id, subject: 'S', value: '5' });
  assert.deepEqual(changes(base(), next, titles), [{ title: 'G', body: '5' }]);
});
