// What the screens call: one snapshot of everything shown on the main tabs,
// and the message operations. Each section is read independently, so one
// endpoint a school has switched off does not empty the whole app.
import { LibrusError, downloadMessageAttachment, getData, getMessages, postData, postMessage } from './http';
import * as p from './parse';
import type { Assignment, Attendance, FullMessage, Grade, Json, Lesson, MessageItem, Notice, Recipient, SchoolEvent } from './parse';

export type Mailbox = 'inbox' | 'outbox' | 'archive/inbox';

export interface Snapshot {
  fetchedAt: number;
  student: { firstName: string; lastName: string; className: string; endFirstSemester: string };
  grades: Grade[];
  timetable: Record<string, Lesson[]>;
  events: SchoolEvent[];
  assignments: Assignment[];
  notices: Notice[];
  attendances: Attendance[];
  // `issue`: why the messages did not load (kind and our own short text).
  messages: { available: boolean; unread: number; inbox: MessageItem[]; issue?: { kind: string; text: string } };
}

export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function monday(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return out;
}

// A missing or refused section reads as empty; a network failure still fails
// the whole load, so stale cached data is kept instead of being replaced by
// a half-empty snapshot.
async function optional(endpoint: string, params?: Record<string, string>): Promise<Json> {
  try {
    return await getData(endpoint, params);
  } catch (err) {
    if (err instanceof LibrusError && (err.kind === 'unexpected' || err.kind === 'session')) return {};
    throw err;
  }
}

// Resolves only with what Librus really answered; an empty inbox means
// Librus said there are no messages. Any failure throws.
export async function loadMessages(): Promise<Snapshot['messages']> {
  const [unread, list] = await Promise.all([getMessages('inbox/unreadMessagesCount'), listMessages('inbox')]);
  return { available: true, unread: p.parseUnreadCount(unread), inbox: list };
}

export function messagesIssue(err: unknown): Snapshot['messages'] {
  const kind = err instanceof LibrusError ? err.kind : 'unexpected';
  return { available: false, unread: 0, inbox: [], issue: { kind, text: String(err instanceof Error ? err.message : err).slice(0, 120) } };
}

export async function loadSnapshot(): Promise<Snapshot> {
  const week = monday(new Date());
  const nextWeek = new Date(week);
  nextWeek.setDate(week.getDate() + 7);
  const lastWeek = new Date(week);
  lastWeek.setDate(week.getDate() - 7);

  // `Me` first and alone: it renews a dead session once, before the burst.
  const me = await getData('Me');
  // Next and alone, as the library does after a login. A failure never
  // fails the rest: it is kept as the reason and asked again later.
  const messages = await loadMessages().catch(messagesIssue);
  const [cls, subjectsRaw, usersRaw, roomsRaw, catsRaw, commentsRaw, gradesRaw, tt1, tt2, eventsRaw, eventCatsRaw, assignmentsRaw, noticesRaw, attRaw, attTypes, lessons, tt0] =
    await Promise.all([
      optional('Classes'),
      optional('Subjects'),
      optional('Users'),
      optional('Classrooms'),
      optional('Grades/Categories'),
      optional('Grades/Comments'),
      optional('Grades'),
      optional('Timetables', { weekStart: iso(week) }),
      optional('Timetables', { weekStart: iso(nextWeek) }),
      optional('HomeWorks'),
      optional('HomeWorks/Categories'),
      optional('HomeWorkAssignments'),
      optional('SchoolNotices'),
      optional('Attendances'),
      optional('Attendances/Types'),
      optional('Lessons'),
      optional('Timetables', { weekStart: iso(lastWeek) }),
    ]);

  // Schools often type subject names in lower case; shown with a capital.
  const subjects = p.idNameMap(subjectsRaw, 'Subjects');
  for (const [id, name] of subjects) subjects.set(id, name.charAt(0).toLocaleUpperCase('pl') + name.slice(1));
  const teachers = p.idNameMap(usersRaw, 'Users');
  const rooms = new Map<number, string>();
  for (const room of p.items(roomsRaw.Classrooms)) {
    const id = p.asInt(room.Id);
    if (id !== null) rooms.set(id, p.text(room.Symbol) || p.text(room.Name));
  }
  const klass = p.parseClass(cls);
  const ref = { subjects, teachers, rooms };

  return {
    fetchedAt: Date.now(),
    student: { ...p.parseMe(me), className: klass.name, endFirstSemester: klass.endFirstSemester },
    grades: p.parseGrades(gradesRaw, { subjects, teachers, categories: p.parseGradeCategories(catsRaw), comments: p.parseCommentMap(commentsRaw) }),
    timetable: { ...p.parseTimetable(tt0, ref), ...p.parseTimetable(tt1, ref), ...p.parseTimetable(tt2, ref) },
    events: p.parseEvents(eventsRaw, { subjects, categories: p.idNameMap(eventCatsRaw, 'Categories') }),
    assignments: p.parseAssignments(assignmentsRaw, teachers),
    notices: p.parseNotices(noticesRaw, teachers),
    attendances: p.parseAttendances(attRaw, { types: attTypes, lessons, subjects }),
    messages,
  };
}

export async function listMessages(mailbox: Mailbox): Promise<MessageItem[]> {
  return p.parseMessageList(await getMessages(`${mailbox}/messages?limit=50`, { arrayKey: 'data' }));
}

// Opening a message marks it read on Librus's side. Only ever called when
// the user taps a message.
export async function openMessage(mailbox: Mailbox, id: string): Promise<FullMessage | null> {
  return p.parseMessage(await getMessages(`${mailbox}/messages/${encodeURIComponent(id)}`), id);
}

export async function loadRecipientGroups(): Promise<{ id: string; name: string }[]> {
  return p.recipientGroups(await getMessages('receivers/types?includeClass=true'));
}

export async function loadRecipients(group: { id: string; name: string }): Promise<Recipient[]> {
  return p.parseRecipients(group, await getMessages(`receivers/groups/school-employees?receiverType=${encodeURIComponent(group.id)}`));
}

// true = sent, false = certainly not sent, null = unknown (check "Wysłane").
export async function sendMessage(accountIds: string[], topic: string, text: string, replyTo?: string): Promise<boolean | null> {
  if (p.validateMessage(accountIds, topic, text) !== null) return false;
  const body: Json = {
    receivers: { schoolReceivers: accountIds.map((accountId) => ({ accountId })) },
    topic: p.encodeTopic(topic.trim()),
    content: p.encodeText(text.trim()),
    storageId: null,
    category: 'normal',
  };
  if (replyTo !== undefined) body.originalMessageId = Number(replyTo);
  const result = await postMessage(replyTo === undefined ? 'messages' : 'messages/reply', body);
  if (result.sent !== true) return result.sent;
  return p.sendAccepted(result.payload) ? true : null;
}

export function downloadAttachment(attachmentId: string, messageId: string): Promise<Uint8Array> {
  return downloadMessageAttachment(attachmentId, messageId);
}

// Only offered while Librus allows it for the message (`canWithdraw`).
export async function withdrawMessage(id: string): Promise<void> {
  if (!/^\d+$/.test(id)) throw new LibrusError('unexpected', 'Bad message id.');
  await getMessages(`messages/${id}/withdrawal`, { method: 'PUT', lenient: true });
}

// The same as opening the notice in Librus. A notice that is already read
// answers HTTP 400 InvalidRequest, which counts as done.
export async function markNoticeRead(id: string): Promise<void> {
  try {
    await postData(`SchoolNotices/MarkAsRead/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof LibrusError && err.status === 400 && err.message.includes('InvalidRequest')) return;
    throw err;
  }
}
