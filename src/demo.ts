// Sample data for the browser preview during development only
// (EXPO_PUBLIC_DEMO=1). Every name, grade and message here is invented.
import type { Snapshot } from './librus/api';
import { iso, monday } from './librus/api';
import type { FullMessage, Grade, Lesson, MessageItem } from './librus/parse';

const now = new Date();
const today = iso(now);
const day = (offset: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return iso(d);
};

let gid = 0;
const g = (subject: string, values: string, category = 'Sprawdzian', weight = 3): Grade[] =>
  values.split(' ').map((value, i) => ({
    id: (gid += 1), value, subjectId: subject.length, subject, category, weight, counts: true, semester: 1,
    addDate: `${day(-i * 3)} 10:42:00`, teacher: 'Adam Nowicki', comments: i === 0 ? ['Ułamki zwykłe, 27 na 30 punktów. Bardzo dobra praca.'] : [], final: false,
  }));

const l = (no: number, from: string, to: string, subject: string, room: string, extra: Partial<Lesson> = {}): Lesson => ({
  no, from, to, subject, teacher: 'Anna Wrona', room, canceled: false, substitution: false, note: '', was: '', ...extra,
});
// Seven lessons laid around the present moment, so the preview always has
// a lesson going on: the third one started 20 minutes ago.
const base = Math.max(0, Math.min(now.getHours() * 60 + now.getMinutes() - 130, 24 * 60 - 7 * 55));
const at = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const slot = (i: number, subject: string, room: string, extra: Partial<Lesson> = {}) => l(i + 1, at(base + i * 55), at(base + i * 55 + 45), subject, room, extra);
const school = [
  slot(0, 'SS-PS', 'hala'), slot(1, 'Język polski', '7'), slot(2, 'Przyroda', '21'),
  slot(3, 'Wychowanie fizyczne', 'gimn.', { substitution: true, was: 'Historia', note: 'Zastępstwo za p. Dąbrowskiego' }), slot(4, 'Język angielski', '9', { substitution: true }),
  slot(5, 'Muzyka', '3', { canceled: true }), slot(6, 'Religia', '15'),
];
const week = monday(now);
const timetable: Snapshot['timetable'] = {};
for (let i = -7; i < 14; i += 1) {
  const d = new Date(week);
  d.setDate(week.getDate() + i);
  timetable[iso(d)] = d.getDay() === 0 || d.getDay() === 6 ? [] : school;
}

const inbox: MessageItem[] = [
  { id: '1', sender: 'Marta Kowalczyk', receiver: '', topic: 'Wycieczka do Centrum Nauki: zgoda rodziców', preview: 'Szanowni Państwo, w piątek klasa 6b jedzie do Centrum Nauki.', sendDate: `${today} 09:15:00`, read: false, hasAttachment: true },
  { id: '2', sender: 'Adam Nowicki', receiver: '', topic: 'Wyniki sprawdzianu z ułamków', preview: 'Dzień dobry, sprawdziany zostały ocenione.', sendDate: `${day(-1)} 14:02:00`, read: false, hasAttachment: false },
  { id: '3', sender: 'Sekretariat', receiver: '', topic: 'Opłata za obiady w styczniu', preview: 'Przypominamy o terminie wpłaty do 5 stycznia.', sendDate: `${day(-4)} 08:30:00`, read: true, hasAttachment: false },
];

const snapshot = (): Snapshot => ({
  fetchedAt: Date.now(),
  student: { firstName: 'Zosia', lastName: 'Wiśniewska', className: '6b', endFirstSemester: day(40) },
  grades: [
    ...g('Matematyka', '5 4 5 3+ 4 5 4 3'), ...g('Język polski', '4+ 5 4 4-', 'Kartkówka', 2), ...g('Język angielski', '5 5- 6'), ...g('Historia', '5 5 4'),
    ...g('Geografia', '4 4+ 3 5'), ...g('Biologia', '4 3 5 4+'), ...g('Informatyka', '6 5'), ...g('Technika', '5 5'), ...g('Plastyka', '6 5 5'),
    ...g('Muzyka', '5'), ...g('Wychowanie fizyczne', '5 6 5 5'), ...g('Religia', '5 np'),
    ...g('Matematyka', '4').map((x) => ({ ...x, final: true, kind: 'proposed' as const })), ...g('Historia', '5').map((x) => ({ ...x, final: true, kind: 'issued' as const })),
    ...g('Geografia', '2').map((x) => ({ ...x, final: true, kind: 'proposed' as const })),
  ],
  timetable,
  events: [
    { id: 3, date: today, timeFrom: '', subject: 'Język angielski', category: 'Sprawdzian wiadomości', content: 'Unit 4: czasy przeszłe, słownictwo ze stron 52–58.' },
    { id: 1, date: day(3), timeFrom: '08:55', subject: 'Język angielski', category: 'Sprawdzian', content: 'Unit 4' },
    { id: 2, date: day(6), timeFrom: '', subject: 'Geografia', category: 'Kartkówka', content: 'Mapa Europy' },
  ],
  assignments: [
    { id: 1, topic: 'Karta pracy: budowa komórki', text: 'Uzupełnij kartę pracy ze strony 34.', teacher: 'Jan Mazur', date: day(-1), dueDate: day(2) },
    { id: 2, topic: 'Zadania 4–9, strona 87', text: '', teacher: 'Adam Nowicki', date: day(-2), dueDate: day(3) },
  ],
  notices: [
    { id: '1', subject: 'Zebranie z rodzicami', content: 'Zapraszam na zebranie klasy 6b w czwartek o 17:30 w sali 7. Omówimy oceny przewidywane i wycieczkę.', startDate: today, author: 'Marta Kowalczyk', wasRead: false },
    { id: '2', subject: 'Przerwa świąteczna', content: 'Zimowa przerwa świąteczna trwa od 23 grudnia do 1 stycznia.', startDate: day(-4), author: 'Dyrekcja', wasRead: true },
  ],
  attendances: [
    { id: '1', date: day(-7), lessonNo: 1, semester: 1, type: 'Nieobecność', presence: false, subject: 'Matematyka' },
    { id: '2', date: day(-19), lessonNo: 2, semester: 1, type: 'Spóźnienie', presence: false, subject: 'Historia' },
    { id: '3', date: day(-19), lessonNo: 3, semester: 1, type: 'Obecność', presence: true, subject: 'Historia' },
  ],
  messages: { available: true, unread: 2, inbox },
});

const full: FullMessage = {
  id: '1', sender: 'Marta Kowalczyk', senderId: '4711', topic: 'Wycieczka do Centrum Nauki: zgoda rodziców',
  content: 'Szanowni Państwo,\n\nw piątek klasa 6b jedzie do Centrum Nauki. Wyjazd spod szkoły o 8:15, powrót około 14:30.\n\nProszę o wypełnienie zgody z załącznika i przekazanie jej przez dziecko do środy.\n\nZ poważaniem\nMarta Kowalczyk',
  sendDate: `${today} 09:15:00`, attachments: [{ id: '9', filename: 'zgoda_wycieczka.pdf' }], receivers: [], noReply: false, canWithdraw: false, withdrawn: false,
};

export const backend = {
  login: async (_username: string, _password: string) => {},
  logout: async () => {},
  setCredentials: (_value: { username: string; password: string } | null) => {},
  loadSnapshot: async () => snapshot(),
  loadMessages: async () => snapshot().messages,
  messagesIssue: (): Snapshot['messages'] => ({ available: false, unread: 0, inbox: [] }),
  listMessages: async (mailbox: string) => (await new Promise((resolve) => setTimeout(resolve, mailbox === 'inbox' ? 0 : 2500)), mailbox === 'inbox' ? inbox : mailbox === 'outbox' ? [{ ...inbox[2], id: '8', receiver: 'Marta Kowalczyk', topic: 'Re: Lektura na styczeń', read: true }] : []),
  openMessage: async (mailbox: string, id: string): Promise<FullMessage | null> => ({ ...full, id, canWithdraw: mailbox === 'outbox' }),
  loadRecipientGroups: async () => [{ id: 'tutors', name: 'Wychowawca' }, { id: 'teachers', name: 'Nauczyciele' }],
  loadRecipients: async (group: { id: string; name: string }) => [
    { accountId: '4711', name: 'Kowalczyk Marta', group: group.id, groupName: group.name },
    ...(group.id === 'teachers' ? [{ accountId: '4712', name: 'Nowicki Adam', group: group.id, groupName: group.name }] : []),
  ],
  sendMessage: async (_ids: string[], _topic: string, _text: string, _replyTo?: string): Promise<boolean | null> => null,
  downloadAttachment: async (_attachmentId: string, _messageId: string) => new Uint8Array(),
  withdrawMessage: async (_id: string) => {},
  markNoticeRead: async (_id: string) => {},
};
