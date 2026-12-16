// What is new between two snapshots: the text of the notifications shown
// after a background check. Pure, so it can be tested without a phone.
import type { Snapshot } from './librus/api';

export interface Change {
  title: string;
  body: string;
}

export interface ChangeTitles {
  grade: string;
  message: string;
  notice: string;
  event: string;
}

// More new items of one kind than this become a single "N" notification.
const MAX_EACH = 3;

function fresh<T extends { id: string | number }>(prev: T[], next: T[]): T[] {
  const known = new Set(prev.map((x) => x.id));
  return next.filter((x) => !known.has(x.id));
}

export function changes(prev: Snapshot, next: Snapshot, titles: ChangeTitles): Change[] {
  const out: Change[] = [];
  const add = (title: string, bodies: string[]) => {
    if (bodies.length > MAX_EACH) out.push({ title, body: String(bodies.length) });
    else for (const body of bodies) out.push({ title, body });
  };
  add(titles.grade, fresh(prev.grades, next.grades).map((g) => `${g.subject}: ${g.value}`));
  add(titles.message, fresh(prev.messages.inbox, next.messages.inbox).filter((m) => !m.read).map((m) => `${m.sender}: ${m.topic}`));
  add(titles.notice, fresh(prev.notices, next.notices).map((n) => n.subject));
  add(titles.event, fresh(prev.events, next.events).map((e) => [e.subject || e.category, e.date].filter(Boolean).join(' · ')));
  return out;
}
