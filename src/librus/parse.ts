// Pure parsers for Librus Synergia payloads. A TypeScript port of the parsing
// rules in MichalZaniewicz/librus-synergia 0.3.36 (MIT, (c) 2026 Michal
// Zaniewicz). No React Native imports here, so the file runs under plain Node
// for the tests in parse.test.ts.

export type Json = Record<string, unknown>;

export interface Grade {
  id: number;
  value: string;
  subjectId: number | null;
  subject: string;
  category: string;
  weight: number;
  counts: boolean;
  semester: number;
  addDate: string;
  teacher: string;
  comments: string[];
  // A proposed or issued semester/year grade: not part of the average.
  final: boolean;
  kind?: 'proposed' | 'issued';
}

export interface Lesson {
  no: number | null;
  from: string;
  to: string;
  subject: string;
  teacher: string;
  room: string;
  canceled: boolean;
  substitution: boolean;
  note: string;
  // The subject this lesson replaced, when it is a substitution.
  was: string;
}

export interface SchoolEvent {
  id: number;
  date: string;
  timeFrom: string;
  subject: string;
  category: string;
  content: string;
}

export interface Assignment {
  id: number;
  topic: string;
  text: string;
  teacher: string;
  date: string;
  dueDate: string;
}

export interface Notice {
  id: string;
  subject: string;
  content: string;
  startDate: string;
  author: string;
  wasRead: boolean;
}

export interface Attendance {
  id: string;
  date: string;
  lessonNo: number | null;
  semester: number;
  type: string;
  presence: boolean;
  subject: string;
}

export interface MessageItem {
  id: string;
  sender: string;
  receiver: string;
  topic: string;
  preview: string;
  sendDate: string;
  read: boolean;
  hasAttachment: boolean;
}

export interface FullMessage {
  id: string;
  sender: string;
  senderId: string | null;
  topic: string;
  content: string;
  sendDate: string;
  attachments: { id: string; filename: string }[];
  receivers: string[];
  noReply: boolean;
  canWithdraw: boolean;
  withdrawn: boolean;
}

export interface Recipient {
  accountId: string;
  name: string;
  group: string;
  groupName: string;
}

export const MESSAGE_MAX_TOPIC = 200;
export const MESSAGE_MAX_TEXT = 10000;

const RECIPIENT_GROUPS = [
  'tutors', 'teachers', 'headteachers', 'secretary', 'counsellor', 'specialCounsellor', 'psychologist',
  'pedagogue', 'speechTherapist', 'librarian', 'otherSpecialist', 'typhlopedagogue', 'admin',
];
const RECIPIENT_SKIPPED = ['parentsCouncil', 'schoolParentsCouncil', 'customGroups', 'sadmin'];

export function obj(value: unknown): Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}

export function items(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter((v) => v !== null && typeof v === 'object' && !Array.isArray(v)) : [];
}

export function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value : String(value);
}

// Timetables gives ids as strings ("41999"), other endpoints as numbers.
export function asInt(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isInteger(n) ? n : null;
}

function flag(value: unknown): boolean {
  if (typeof value === 'string') return ['1', 'true'].includes(value.trim().toLowerCase());
  return Boolean(value);
}

function idText(value: unknown): string | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const s = String(value).trim();
  return /^\d+$/.test(s) ? s : null;
}

// "5+", "4-", "3", "bz"... -> number, or null when it does not count.
// ponytail: fixed +0.5 / -0.25, the library's default; read GradingSystem if a school differs.
export function gradeValue(raw: string): number | null {
  let value = raw.trim();
  if (!value) return null;
  let modifier = 0;
  if (value.endsWith('+')) {
    modifier = 0.5;
    value = value.slice(0, -1);
  } else if (value.endsWith('-')) {
    modifier = -0.25;
    value = value.slice(0, -1);
  }
  if (!/^\d+([.,]\d+)?$/.test(value)) return null;
  const base = Number(value.replace(',', '.'));
  if (modifier && base === 0) return null;
  const n = base + modifier;
  return n > 0 && n <= 6.5 ? n : null;
}

export function average(grades: Grade[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const g of grades) {
    const v = gradeValue(g.value);
    if (v === null || !g.counts || g.final || g.weight <= 0) continue;
    sum += v * g.weight;
    weights += g.weight;
  }
  return weights ? sum / weights : null;
}

export function idNameMap(payload: Json, key: string): Map<number, string> {
  const result = new Map<number, string>();
  for (const item of items(payload[key])) {
    const id = asInt(item.Id);
    if (id === null) continue;
    const full = `${text(item.FirstName)} ${text(item.LastName)}`.trim();
    const name = text(item.Name) || text(item.CategoryName) || full;
    if (name) result.set(id, name);
  }
  return result;
}

export function parseMe(payload: Json): { firstName: string; lastName: string } {
  const user = obj(obj(payload.Me).User);
  return { firstName: text(user.FirstName), lastName: text(user.LastName) };
}

export function parseClass(payload: Json): { name: string; endFirstSemester: string } {
  const cls = obj(payload.Class);
  return { name: `${text(cls.Number)}${text(cls.Symbol)}`, endFirstSemester: text(cls.EndFirstSemester) };
}

interface Category {
  name: string;
  weight: number;
  counts: boolean;
}

export function parseGradeCategories(payload: Json): Map<number, Category> {
  const result = new Map<number, Category>();
  for (const item of items(payload.Categories)) {
    const id = asInt(item.Id);
    if (id === null) continue;
    const w = Number(item.Weight);
    result.set(id, {
      name: text(item.Name),
      weight: item.Weight === null || item.Weight === undefined || Number.isNaN(w) ? 1 : w,
      counts: item.CountToTheAverage === null || item.CountToTheAverage === undefined ? true : Boolean(item.CountToTheAverage),
    });
  }
  return result;
}

export function parseCommentMap(payload: Json): Map<number, string> {
  const result = new Map<number, string>();
  for (const item of items(payload.Comments)) {
    const id = asInt(item.Id);
    if (id !== null && typeof item.Text === 'string' && item.Text) result.set(id, item.Text);
  }
  return result;
}

// A grade's Comments field is a list of ids (bare or {"Id"}) into Grades/Comments.
function resolveComments(raw: unknown, comments: Map<number, string>): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    const o = obj(entry);
    if (o.Text) {
      out.push(text(o.Text));
      continue;
    }
    const id = asInt(entry !== null && typeof entry === 'object' ? o.Id : entry);
    const found = id === null ? undefined : comments.get(id);
    if (found) out.push(found);
  }
  return out;
}

// Librus flags the proposed ("przewidywana") and the issued semester or year
// grade. Some schools enter the proposed one as an ordinary grade in a
// category named so; that name counts too.
function gradeKind(item: Json, category: string): { final: boolean; kind?: 'proposed' | 'issued' } {
  if (item.IsSemester || item.IsFinal) return { final: true, kind: 'issued' };
  if (item.IsSemesterProposition || item.IsFinalProposition || /przewidywan|proponowan/i.test(category)) return { final: true, kind: 'proposed' };
  return { final: false };
}

// What stands for the subject in a semester: the issued grade, else the
// proposed one, else nothing (the screen then shows the computed average).
export function summaryGrade(grades: Grade[]): Grade | null {
  return grades.find((g) => g.kind === 'issued') ?? grades.find((g) => g.kind === 'proposed') ?? null;
}

export function parseGrades(
  payload: Json,
  ref: { subjects: Map<number, string>; teachers: Map<number, string>; categories: Map<number, Category>; comments: Map<number, string> },
): Grade[] {
  const grades: Grade[] = [];
  for (const item of items(payload.Grades)) {
    const id = asInt(item.Id);
    if (id === null) continue;
    const category = ref.categories.get(asInt(obj(item.Category).Id) ?? -1);
    const subjectId = asInt(obj(item.Subject).Id);
    grades.push({
      id,
      value: text(item.Grade),
      subjectId,
      subject: ref.subjects.get(subjectId ?? -1) ?? '',
      category: category?.name ?? '',
      weight: category?.weight ?? 1,
      counts: category?.counts ?? true,
      semester: asInt(item.Semester) ?? 1,
      addDate: text(item.AddDate),
      teacher: ref.teachers.get(asInt(obj(item.AddedBy).Id) ?? -1) ?? '',
      comments: resolveComments(item.Comments, ref.comments),
      ...gradeKind(item, category?.name ?? ''),
    });
  }
  return grades;
}

// Timetable: { "2026-12-14": [ [lesson, ...] per period slot, ... ], ... }
export function parseTimetable(
  payload: Json,
  ref: { subjects: Map<number, string>; teachers: Map<number, string>; rooms: Map<number, string> },
): Record<string, Lesson[]> {
  const result: Record<string, Lesson[]> = {};
  const timetable = obj(payload.Timetable);
  for (const date of Object.keys(timetable)) {
    const slots = timetable[date];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(slots)) continue;
    const lessons: Lesson[] = [];
    for (const slot of slots) {
      for (const raw of items(slot)) {
        const subject = obj(raw.Subject);
        const teacher = obj(raw.Teacher);
        lessons.push({
          no: asInt(raw.LessonNo),
          from: text(raw.HourFrom),
          to: text(raw.HourTo),
          subject: ref.subjects.get(asInt(subject.Id) ?? -1) ?? text(subject.Name),
          teacher: ref.teachers.get(asInt(teacher.Id) ?? -1) ?? `${text(teacher.FirstName)} ${text(teacher.LastName)}`.trim(),
          room: ref.rooms.get(asInt(obj(raw.Classroom).Id) ?? -1) ?? '',
          canceled: Boolean(raw.IsCanceled),
          substitution: Boolean(raw.IsSubstitutionClass),
          note: text(raw.SubstitutionNote),
          was: ref.subjects.get(asInt(obj(raw.OrgSubject).Id) ?? -1) ?? '',
        });
      }
    }
    result[date] = lessons;
  }
  return result;
}

export function parseEvents(payload: Json, ref: { subjects: Map<number, string>; categories: Map<number, string> }): SchoolEvent[] {
  const events: SchoolEvent[] = [];
  for (const item of items(payload.HomeWorks)) {
    const id = asInt(item.Id);
    if (id === null) continue;
    events.push({
      id,
      date: text(item.Date),
      timeFrom: text(item.TimeFrom),
      subject: ref.subjects.get(asInt(obj(item.Subject).Id) ?? -1) ?? '',
      category: ref.categories.get(asInt(obj(item.Category).Id) ?? -1) ?? '',
      content: text(item.Content),
    });
  }
  return events;
}

export function parseAssignments(payload: Json, teachers: Map<number, string>): Assignment[] {
  const out: Assignment[] = [];
  for (const item of items(payload.HomeWorkAssignments)) {
    const id = asInt(item.Id);
    if (id === null) continue;
    out.push({
      id,
      topic: text(item.Topic),
      text: flattenHtml(text(item.Text)),
      teacher: teachers.get(asInt(obj(item.Teacher).Id) ?? -1) ?? '',
      date: text(item.Date),
      dueDate: text(item.DueDate),
    });
  }
  return out;
}

export function parseNotices(payload: Json, teachers: Map<number, string>): Notice[] {
  const out: Notice[] = [];
  for (const item of items(payload.SchoolNotices)) {
    if (item.Id === null || item.Id === undefined) continue;
    out.push({
      id: text(item.Id),
      subject: text(item.Subject),
      content: flattenHtml(text(item.Content)),
      startDate: text(item.StartDate) || text(item.CreationDate).slice(0, 10),
      author: teachers.get(asInt(obj(item.AddedBy).Id) ?? -1) ?? '',
      wasRead: Boolean(item.WasRead),
    });
  }
  return out;
}

export function parseAttendances(
  payload: Json,
  ref: { types: Json; lessons: Json; subjects: Map<number, string> },
): Attendance[] {
  const types = new Map<number, { name: string; presence: boolean }>();
  for (const item of items(ref.types.Types)) {
    const id = asInt(item.Id);
    if (id === null) continue;
    types.set(id, { name: text(item.Name) || text(item.Short), presence: Boolean(item.IsPresenceKind) });
  }
  const lessonSubject = new Map<number, number>();
  for (const item of items(ref.lessons.Lessons)) {
    const id = asInt(item.Id);
    const subjectId = asInt(obj(item.Subject).Id);
    if (id !== null && subjectId !== null) lessonSubject.set(id, subjectId);
  }
  const out: Attendance[] = [];
  for (const item of items(payload.Attendances)) {
    if (item.Id === null || item.Id === undefined) continue;
    const type = types.get(asInt(obj(item.Type).Id) ?? -1);
    const subjectId = lessonSubject.get(asInt(obj(item.Lesson).Id) ?? -1);
    out.push({
      id: text(item.Id),
      date: text(item.Date),
      lessonNo: asInt(item.LessonNo),
      semester: asInt(item.Semester) ?? 1,
      type: type?.name ?? '',
      presence: type?.presence ?? false,
      subject: ref.subjects.get(subjectId ?? -1) ?? '',
    });
  }
  return out;
}

// ---- text helpers -------------------------------------------------------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(raw: string): number[] | null {
  const clean = raw.replace(/\s+/g, '').replace(/=+$/, '');
  if (!clean || /[^A-Za-z0-9+/]/.test(clean)) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    buffer = (buffer << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

// Tolerant UTF-8 decode: Librus cuts list previews at a byte length, which
// can land inside a multi-byte character; broken sequences are dropped.
function utf8Decode(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    const need = b < 0x80 ? 0 : b >= 0xc2 && b < 0xe0 ? 1 : b >= 0xe0 && b < 0xf0 ? 2 : b >= 0xf0 && b < 0xf5 ? 3 : -1;
    if (need < 0) {
      i += 1;
      continue;
    }
    if (i + need >= bytes.length) break;
    let code = need === 0 ? b : b & (0x3f >> need);
    let ok = true;
    for (let k = 1; k <= need; k += 1) {
      const c = bytes[i + k];
      if (c === undefined || (c & 0xc0) !== 0x80) {
        ok = false;
        break;
      }
      code = (code << 6) | (c & 0x3f);
    }
    if (!ok) {
      i += 1;
      continue;
    }
    out += String.fromCodePoint(code);
    i += need + 1;
  }
  return out;
}

function utf8ToBase64(value: string): string {
  const bytes: number[] = [];
  for (const ch of value) {
    const c = ch.codePointAt(0) as number;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : B64[c & 63];
  }
  return out;
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', oacute: 'ó', Oacute: 'Ó', ndash: '–', mdash: '—', hellip: '…',
  bdquo: '„', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', sect: '§', deg: '°',
};

function unescapeHtml(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name] ?? whole;
  });
}

export function flattenHtml(value: string): string {
  if (!value.includes('<') && !value.includes('&')) return value;
  let out = value.replace(/<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
    const label = inner.replace(/<[^>]+>/g, '').trim();
    const link = href.trim();
    return !label || label === link ? link : `${label} (${link})`;
  });
  out = out.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div|li|h[1-6])>/gi, '\n').replace(/<[^>]+>/g, '');
  return unescapeHtml(out).replace(/\n{3,}/g, '\n\n').trim();
}

// Message bodies are base64 of `<Message><Content><![CDATA[...]]></Content></Message>`.
export function decodeMessageContent(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const bytes = base64ToBytes(raw);
  if (bytes === null) return raw;
  let decoded = utf8Decode(bytes);
  const closed = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(decoded);
  const open = closed ? null : /<!\[CDATA\[([\s\S]*)$/.exec(decoded);
  if (closed) decoded = closed[1];
  else if (open) decoded = open[1];
  return flattenHtml(decoded);
}

export function encodeTopic(topic: string): string {
  return utf8ToBase64(topic);
}

// The reader shows the body as HTML, so "<" and "&" are escaped first.
export function encodeText(value: string): string {
  const escaped = value.replace(/\r\n/g, '\n').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return utf8ToBase64(escaped);
}

export function replyTopic(topic: string): string {
  const t = topic.trim();
  return (t.toLowerCase().startsWith('re:') ? t : `Re: ${t}`).slice(0, MESSAGE_MAX_TOPIC);
}

// ---- messages -----------------------------------------------------------

function senderName(item: Json): string {
  return text(item.senderName) || `${text(item.senderFirstName)} ${text(item.senderLastName)}`.trim();
}

export function parseMessageList(payload: Json): MessageItem[] {
  const out: MessageItem[] = [];
  for (const item of items(payload.data)) {
    if (item.messageId === null || item.messageId === undefined) continue;
    out.push({
      id: text(item.messageId),
      sender: senderName(item),
      receiver: text(item.receiverName) || `${text(item.receiverFirstName)} ${text(item.receiverLastName)}`.trim(),
      topic: text(item.topic),
      preview: decodeMessageContent(item.content ?? '').replace(/\s+/g, ' '),
      sendDate: text(item.sendDate),
      read: Boolean(item.readDate),
      hasAttachment: Boolean(item.isAnyFileAttached),
    });
  }
  return out;
}

export function parseUnreadCount(payload: Json): number {
  return asInt(obj(payload.data).inbox) ?? 0;
}

export function parseMessage(payload: Json, id: string): FullMessage | null {
  if (payload.data === null || typeof payload.data !== 'object' || Array.isArray(payload.data)) return null;
  const data = obj(payload.data);
  return {
    id,
    sender: senderName(data),
    senderId: idText(data.senderId),
    topic: text(data.topic),
    content: decodeMessageContent(data.Message ?? ''),
    sendDate: text(data.sendDate),
    attachments: items(data.attachments)
      .filter((a) => a.id !== null && a.id !== undefined)
      .map((a) => ({ id: text(a.id), filename: text(a.filename) })),
    receivers: items(data.receivers)
      .map((r) => `${text(r.firstName)} ${text(r.lastName)}`.trim())
      .filter(Boolean),
    noReply: flag(data.noReply),
    canWithdraw: flag(data.enableMessageWithdrawn),
    withdrawn: flag(data.isMessageWithdrawn),
  };
}

export function recipientGroups(typesPayload: Json): { id: string; name: string }[] {
  const offered = items(obj(typesPayload.data).list)
    .filter((i) => i.id)
    .map((i) => ({ id: text(i.id), name: text(i.name) }));
  const known = RECIPIENT_GROUPS.flatMap((g) => offered.filter((o) => o.id === g).slice(0, 1));
  const others = offered.filter(
    (o, index) => !RECIPIENT_GROUPS.includes(o.id) && !RECIPIENT_SKIPPED.includes(o.id) && offered.findIndex((x) => x.id === o.id) === index,
  );
  return [...known, ...others];
}

export function parseRecipients(group: { id: string; name: string }, payload: Json): Recipient[] {
  const out: Recipient[] = [];
  for (const item of items(payload.receivers)) {
    const accountId = idText(item.accountId);
    if (accountId === null) continue;
    out.push({ accountId, name: text(item.label).trim(), group: group.id, groupName: group.name || group.id });
  }
  return out;
}

// A success status means accepted, as in Librus's own web app; false only
// when the answer itself reports errors (the message may or may not be out).
export function sendAccepted(payload: Json): boolean {
  if (Array.isArray(payload.errors) ? payload.errors.length : payload.errors) return false;
  const status = obj(payload.data).status ?? payload.status;
  return !(typeof status === 'string' && ['error', 'failed', 'rejected'].includes(status.toLowerCase()));
}

export function validateMessage(recipients: string[], topic: string, body: string): string | null {
  if (!recipients.length || recipients.length > 50 || !recipients.every((r) => /^\d+$/.test(r))) return 'recipients';
  if (!topic.trim() || topic.trim().length > MESSAGE_MAX_TOPIC) return 'topic';
  if (!body.trim() || body.trim().length > MESSAGE_MAX_TEXT) return 'text';
  return null;
}

// Where a redirect's Location header points, seen from the page that sent it.
export function resolveUrl(base: string, location: string): string {
  // iOS refuses plain http (App Transport Security); Librus sends some
  // redirects as http:// and answers them with a 301 to https anyway.
  if (/^https?:\/\//i.test(location)) return location.replace(/^http:/i, 'https:');
  const origin = /^https?:\/\/[^/?#]+/i.exec(base)?.[0] ?? '';
  if (location.startsWith('//')) return `https:${location}`;
  if (location.startsWith('/')) return origin + location;
  const path = base.slice(origin.length).replace(/[?#].*$/, '');
  return `${origin}${path.slice(0, path.lastIndexOf('/') + 1)}${location}`;
}

// Marks that need attention: unprepared (np), no homework (bz) and the
// grades 1 and 2 with their plus/minus forms.
export function isBadGrade(value: string): boolean {
  const v = value.trim().toLowerCase();
  return v === 'np' || v === 'bz' || /^[12](?!\d)/.test(v);
}
