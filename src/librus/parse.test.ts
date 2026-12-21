// Run: node --test src/librus/parse.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as p from './parse.ts';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');

test('grade values and weighted average', () => {
  assert.equal(p.gradeValue('5+'), 5.5);
  assert.equal(p.gradeValue('4-'), 3.75);
  assert.equal(p.gradeValue('3'), 3);
  assert.equal(p.gradeValue('bz'), null);
  assert.equal(p.gradeValue('+'), null);
  assert.equal(p.gradeValue('0+'), null);
  const g = (value: string, weight: number, extra = {}) =>
    ({ id: 1, value, subjectId: 1, subject: '', category: '', weight, counts: true, semester: 1, addDate: '', teacher: '', comments: [], final: false, ...extra });
  assert.equal(p.average([g('6', 1), g('4-', 1)]), 4.875);
  assert.equal(p.average([g('5', 3), g('3', 1), g('np', 5), g('1', 2, { counts: false }), g('2', 1, { final: true })]), 4.5);
  assert.equal(p.average([g('bz', 1)]), null);
});

test('grades resolve subject, category, teacher and comments', () => {
  const ref = {
    subjects: p.idNameMap({ Subjects: [{ Id: 7, Name: 'Matematyka' }] }, 'Subjects'),
    teachers: p.idNameMap({ Users: [{ Id: 3, FirstName: 'Adam', LastName: 'Nowicki' }] }, 'Users'),
    categories: p.parseGradeCategories({ Categories: [{ Id: 9, Name: 'Sprawdzian', Weight: 3, CountToTheAverage: true }] }),
    comments: p.parseCommentMap({ Comments: [{ Id: 50, Text: 'Dobra praca' }] }),
  };
  const grades = p.parseGrades(
    { Grades: [{ Id: 1, Grade: '5', Subject: { Id: 7 }, Category: { Id: 9 }, AddedBy: { Id: 3 }, Semester: 1, AddDate: '2026-12-16 10:42:00', Comments: [{ Id: 50 }, 51] }, { Grade: '1' }, 'junk'] },
    ref,
  );
  assert.equal(grades.length, 1);
  assert.deepEqual(
    { s: grades[0].subject, c: grades[0].category, w: grades[0].weight, t: grades[0].teacher, k: grades[0].comments },
    { s: 'Matematyka', c: 'Sprawdzian', w: 3, t: 'Adam Nowicki', k: ['Dobra praca'] },
  );
  assert.deepEqual(p.parseGrades({ Grades: 'nope' }, ref), []);
});

test('timetable flattens period slots and reads string ids', () => {
  const ref = { subjects: new Map([[41999, 'Geografia']]), teachers: new Map<number, string>(), rooms: new Map([[5, '21']]) };
  const days = p.parseTimetable(
    {
      Timetable: {
        '2026-12-16': [[], [{ LessonNo: '4', HourFrom: '11:50', HourTo: '12:35', Subject: { Id: '41999' }, Teacher: { Id: '8', FirstName: 'Anna', LastName: 'Wrona' }, Classroom: { Id: '5' }, IsCanceled: false, IsSubstitutionClass: true }], [{ LessonNo: 6, Subject: { Id: 1, Name: 'WF' }, IsCanceled: true }]],
        bad: [],
      },
    },
    ref,
  );
  assert.deepEqual(Object.keys(days), ['2026-12-16']);
  assert.equal(days['2026-12-16'].length, 2);
  assert.deepEqual(
    { n: days['2026-12-16'][0].no, s: days['2026-12-16'][0].subject, t: days['2026-12-16'][0].teacher, r: days['2026-12-16'][0].room, x: days['2026-12-16'][0].substitution },
    { n: 4, s: 'Geografia', t: 'Anna Wrona', r: '21', x: true },
  );
  assert.equal(days['2026-12-16'][1].subject, 'WF');
  assert.equal(days['2026-12-16'][1].canceled, true);
});

test('message content: base64, CDATA shell, html, truncated utf-8', () => {
  const body = '<Message><Content><![CDATA[Dzień dobry,<br>proszę o zgodę &amp; podpis. <a href="https://x.pl">link</a>]]></Content></Message>';
  assert.equal(p.decodeMessageContent(b64(body)), 'Dzień dobry,\nproszę o zgodę & podpis. link (https://x.pl)');
  const cut = Buffer.from('Zażółć gęślą', 'utf8').subarray(0, 3).toString('base64');
  assert.equal(p.decodeMessageContent(cut), 'Za');
  assert.equal(p.decodeMessageContent('not base64 !!'), 'not base64 !!');
  assert.equal(p.decodeMessageContent(null), '');
});

test('message encode round-trips through decode', () => {
  assert.equal(Buffer.from(p.encodeTopic('Zgoda na wycieczkę'), 'base64').toString('utf8'), 'Zgoda na wycieczkę');
  assert.equal(Buffer.from(p.encodeText('a < b & c\r\nłódź'), 'base64').toString('utf8'), 'a &lt; b &amp; c\nłódź');
  assert.equal(p.decodeMessageContent(p.encodeText('a < b & c\nłódź 🙂')), 'a < b & c\nłódź 🙂');
  assert.equal(p.replyTopic('Re: Lektura'), 'Re: Lektura');
  assert.equal(p.replyTopic('Lektura'), 'Re: Lektura');
});

test('message list, full message, recipients, send answer', () => {
  const list = p.parseMessageList({ data: [{ messageId: 12, senderFirstName: 'Marta', senderLastName: 'Kowalczyk', topic: 'Wycieczka', content: b64('Szanowni Państwo'), sendDate: '2026-12-16 09:15:00', readDate: null, isAnyFileAttached: 1 }, { topic: 'no id' }] });
  assert.equal(list.length, 1);
  assert.deepEqual({ s: list[0].sender, r: list[0].read, a: list[0].hasAttachment, p: list[0].preview }, { s: 'Marta Kowalczyk', r: false, a: true, p: 'Szanowni Państwo' });
  assert.equal(p.parseUnreadCount({ data: { inbox: '2' } }), 2);
  const full = p.parseMessage({ data: { senderName: 'Marta Kowalczyk', senderId: '4711', topic: 'T', Message: b64('<Message><Content><![CDATA[Tekst]]></Content></Message>'), attachments: [{ id: 9, filename: 'zgoda.pdf' }], noReply: '0' } }, '12');
  assert.deepEqual({ i: full?.senderId, c: full?.content, a: full?.attachments, n: full?.noReply }, { i: '4711', c: 'Tekst', a: [{ id: '9', filename: 'zgoda.pdf' }], n: false });
  assert.equal(p.parseMessage({ data: [] }, '1'), null);
  const groups = p.recipientGroups({ data: { list: [{ id: 'sadmin', name: 'X' }, { id: 'teachers', name: 'Nauczyciele' }, { id: 'tutors', name: 'Wychowawcy' }, { id: 'nurse', name: 'Pielęgniarka' }] } });
  assert.deepEqual(groups.map((g) => g.id), ['tutors', 'teachers', 'nurse']);
  assert.deepEqual(p.parseRecipients(groups[0], { receivers: [{ accountId: 4711, label: ' Kowalczyk Marta ' }, { accountId: 'x' }] }), [{ accountId: '4711', name: 'Kowalczyk Marta', group: 'tutors', groupName: 'Wychowawcy' }]);
  assert.equal(p.sendAccepted({ data: { messageId: 5, status: 'sent' } }), true);
  assert.equal(p.sendAccepted({}), true);
  assert.equal(p.sendAccepted({ errors: [{ m: 'x' }] }), false);
  assert.equal(p.sendAccepted({ data: { status: 'failed' } }), false);
  assert.equal(p.validateMessage(['4711'], 'T', 'B'), null);
  assert.equal(p.validateMessage([], 'T', 'B'), 'recipients');
  assert.equal(p.validateMessage(['1'], ' ', 'B'), 'topic');
});

test('attendances, notices, events tolerate odd shapes', () => {
  const att = p.parseAttendances(
    { Attendances: [{ Id: 'a1', Date: '2026-12-09', LessonNo: 1, Semester: 1, Type: { Id: 1 }, Lesson: { Id: 30 } }] },
    { types: { Types: [{ Id: 1, Name: 'Nieobecność', IsPresenceKind: false }] }, lessons: { Lessons: [{ Id: 30, Subject: { Id: 7 } }] }, subjects: new Map([[7, 'Matematyka']]) },
  );
  assert.deepEqual({ t: att[0].type, s: att[0].subject, p: att[0].presence }, { t: 'Nieobecność', s: 'Matematyka', p: false });
  assert.deepEqual(p.parseNotices({ SchoolNotices: null }, new Map()), []);
  assert.equal(p.parseNotices({ SchoolNotices: [{ Id: 'n1', Subject: 'Zebranie', Content: 'A<br>B', StartDate: '2026-12-16', WasRead: false }] }, new Map())[0].content, 'A\nB');
  assert.equal(p.parseEvents({ HomeWorks: [{ Id: 2, Date: '2026-12-19', Category: 'x', Subject: 5 }] }, { subjects: new Map(), categories: new Map() }).length, 1);
});

test('redirect targets are resolved against the page that sent them', () => {
  const base = 'https://api.librus.pl/OAuth/Authorization?client_id=46';
  assert.equal(p.resolveUrl(base, 'https://synergia.librus.pl/x?a=1'), 'https://synergia.librus.pl/x?a=1');
  assert.equal(p.resolveUrl(base, '/OAuth/Authorization/Grant?client_id=46'), 'https://api.librus.pl/OAuth/Authorization/Grant?client_id=46');
  assert.equal(p.resolveUrl(base, 'Grant?x=1'), 'https://api.librus.pl/OAuth/Grant?x=1');
  assert.equal(p.resolveUrl(base, '//portal.librus.pl/rodzina'), 'https://portal.librus.pl/rodzina');
  assert.equal(p.resolveUrl(base, 'http://wiadomosci.librus.pl/x?a=1'), 'https://wiadomosci.librus.pl/x?a=1');
});

test('grades shown in red', () => {
  for (const bad of ['np', 'Np', 'bz', '1', '1+', '2', '2-', '2+']) assert.equal(p.isBadGrade(bad), true, bad);
  for (const fine of ['3-', '3', '4+', '5', '6', '10', '12', '+', 'zw']) assert.equal(p.isBadGrade(fine), false, fine);
});

test('proposed and issued grades stay out of the average and stand for the subject', () => {
  const cats = new Map([[1, { name: 'Sprawdzian', weight: 2, counts: true }], [2, { name: 'przewidywana roczna', weight: 1, counts: true }]]);
  const ref = { subjects: new Map([[7, 'Matematyka']]), teachers: new Map(), categories: cats, comments: new Map() };
  const item = (Id: number, Grade: string, cat: number, extra = {}) => ({ Id, Grade, Semester: 1, Subject: { Id: 7 }, Category: { Id: cat }, ...extra });
  const plain = p.parseGrades({ Grades: [item(1, '5', 1), item(2, '3', 1)] }, ref as any);
  assert.equal(p.summaryGrade(plain), null);
  const proposed = p.parseGrades({ Grades: [item(1, '5', 1), item(2, '3', 1), item(3, '2', 1, { IsSemesterProposition: true })] }, ref as any);
  assert.equal(p.average(proposed), 4);
  assert.equal(p.summaryGrade(proposed)?.value, '2');
  const byName = p.parseGrades({ Grades: [item(1, '5', 1), item(4, '4', 2)] }, ref as any);
  assert.equal(p.average(byName), 5);
  assert.equal(p.summaryGrade(byName)?.kind, 'proposed');
  const issued = p.parseGrades({ Grades: [item(3, '2', 1, { IsSemesterProposition: true }), item(5, '3', 1, { IsSemester: true })] }, ref as any);
  assert.equal(p.summaryGrade(issued)?.value, '3');
});
