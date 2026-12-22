// What the home screen works out from the timetable: where in the day the
// clock is, which day to open on, how a subject looks. Pure, so it can be
// tested without a phone.
import type { Grade, Lesson, SchoolEvent } from './librus/parse';

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// `part`: how much of the lesson or the break is over, 0..1; `left`: whole
// minutes to its end. `index`: the running lesson, or the one a break ends in.
export type Moment = { kind: 'lesson'; index: number; part: number; left: number } | { kind: 'break'; index: number; part: number; left: number; first: boolean } | { kind: 'none' };

// The hour before the first lesson counts as a break of its own.
const LEAD = 60;

export function moment(lessons: Lesson[], now: number): Moment {
  let prevEnd: number | null = null;
  for (let index = 0; index < lessons.length; index += 1) {
    const l = lessons[index];
    if (l.canceled || !l.from || !l.to) continue;
    const from = mins(l.from);
    const to = mins(l.to);
    if (now >= from && now < to) return { kind: 'lesson', index, part: (now - from) / (to - from), left: Math.ceil(to - now) };
    if (now < from) {
      const start = prevEnd ?? from - LEAD;
      if (now < start) return { kind: 'none' };
      return { kind: 'break', index, part: (now - start) / (from - start), left: Math.ceil(from - now), first: prevEnd === null };
    }
    prevEnd = to;
  }
  return { kind: 'none' };
}

// The day the plan opens on: today while a lesson is still ahead or going
// on, otherwise the next day with lessons.
export function openDay(timetable: Record<string, Lesson[]>, today: string, time: string): string | undefined {
  return Object.keys(timetable).sort().find((d) => d >= today && timetable[d].some((l) => !l.canceled && (d > today || l.to > time)));
}

// When each school day is over: the end of its last lesson that takes place.
export function lastBells(timetable: Record<string, Lesson[]>): { date: string; to: string }[] {
  return Object.keys(timetable)
    .sort()
    .map((date) => ({ date, to: timetable[date].filter((l) => !l.canceled && l.to).map((l) => l.to).sort().pop() ?? '' }))
    .filter((bell) => bell.to);
}

// What a parent should look into: a lesson missed without an excuse, or
// coming late. "Nieobecność usprawiedliwiona" and "Zwolnienie" are settled.
export function unexcused(type: string): boolean {
  // Schools shorten the name as they like: "usprawiedliwiona", "uspr.", "us".
  const excused = /uspr|\bus\b/i.test(type.replace(/nie\s*uspr/gi, ''));
  return /sp[oó][zź]n/i.test(type) || (/nieobecno|^nb\b/i.test(type) && !excused);
}

// The test announced for this lesson, if any.
export function testFor(lesson: Lesson, day: Lesson[], events: SchoolEvent[], date: string): SchoolEvent | undefined {
  return events.find((e) => {
    if (e.date !== date) return false;
    const at = e.timeFrom.slice(0, 5);
    if (!e.subject) return at !== '' && at === lesson.from;
    return e.subject === lesson.subject && (!at || at === lesson.from || !day.some((x) => x.subject === e.subject && x.from === at));
  });
}

export function gradesFor(lesson: Lesson, grades: Grade[], date: string): Grade[] {
  return grades.filter((g) => !g.final && g.subject === lesson.subject && g.addDate.startsWith(date));
}

export type Look = { icon: string; cat: 'g' | 'm' | 'h' | 't' | 'p' | 'o'; tag?: string };

// Every language is the same speech bubble; Polish and English say which
// one inside it.
const LOOKS: [RegExp, Look][] = [
  [/matemat/i, { icon: 'calculator-outline', cat: 'm' }],
  [/polski/i, { icon: 'chatbubble-outline', cat: 'g', tag: 'PL' }],
  [/angiel/i, { icon: 'chatbubble-outline', cat: 'o', tag: 'ENG' }],
  [/j[eę]zyk|niemiec|hiszpa|francus/i, { icon: 'chatbubble-outline', cat: 'o' }],
  [/przyrod|biolog/i, { icon: 'leaf-outline', cat: 'p' }],
  [/geograf/i, { icon: 'earth-outline', cat: 'p' }],
  [/histori|społecze|wos/i, { icon: 'library-outline', cat: 'h' }],
  // SS-PS is how the school writes its volleyball training. `volleyball`
  // and `cross` are not in the icon font: the app draws them itself.
  [/ss[\s-]*ps|siatk/i, { icon: 'volleyball', cat: 't' }],
  [/fizyczn|^wf\b/i, { icon: 'football-outline', cat: 't' }],
  [/muzyk/i, { icon: 'musical-notes-outline', cat: 'h' }],
  [/plastyk/i, { icon: 'color-palette-outline', cat: 'o' }],
  [/informat/i, { icon: 'laptop-outline', cat: 'm' }],
  [/technik/i, { icon: 'construct-outline', cat: 'g' }],
  [/fizyk/i, { icon: 'magnet-outline', cat: 'm' }],
  [/chemi/i, { icon: 'flask-outline', cat: 'p' }],
  [/religi/i, { icon: 'cross', cat: 't' }],
  [/etyk/i, { icon: 'heart-outline', cat: 't' }],
  [/wychowawcz/i, { icon: 'people-outline', cat: 'h' }],
];

export function look(subject: string): Look {
  return LOOKS.find(([re]) => re.test(subject))?.[1] ?? { icon: 'book-outline', cat: 'm' };
}

// A subject's name for a narrow cell of the week table.
export function abbr(subject: string): string {
  if (/wychowanie fizyczne/i.test(subject)) return 'WF';
  const name = subject.replace(/^j[eę]zyk\s+/i, '');
  const cap = name.charAt(0).toUpperCase() + name.slice(1);
  return cap.length > 9 ? `${cap.slice(0, 6)}.` : cap;
}
