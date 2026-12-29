import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clock, parseDate, shortDate, weekday, when } from '../dates';
import { t } from '../i18n';
import { iso, monday } from '../librus/api';
import { isBadGrade, type Grade, type Lesson, type SchoolEvent } from '../librus/parse';
import { KidsLoader } from '../Mascot';
import { abbr, gradesFor, look, moment, testFor, type Moment, unexcused } from '../plan';
import { Drawn, isDrawn, SwapArrows } from '../icons';
import { useApp } from '../store';
import { useTheme, type Cat } from '../theme';
import { Body, Card, Center, GLASS, Glass, KidPhoto, Sheet, Txt, type IconName } from '../ui';

const GAP = 8;
const hm = (value: string) => value.replace(/^0/, '');
const span = (l: Lesson) => `${hm(l.from)}–${hm(l.to)}`;
const day = (value: string) => parseDate(value) as Date;

// The plan of the day is the whole home screen: it fits the screen without
// scrolling, a sideways swipe moves to the next or the previous day, and the
// lesson going on fills from the left as it passes.
export function Home() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { snapshot, problem, problemDetail, refresh, push, kids, username, switchKid } = useApp();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);
  // The day chosen by hand; until then the plan picks the day itself.
  const [picked, setPicked] = useState<string | null>(null);
  const [week, setWeek] = useState(false);
  // Every time the app is opened it shows the day it is, whatever was left on screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setPicked(null);
      setWeek(false);
    });
    return () => sub.remove();
  }, []);
  const [open, setOpen] = useState<{ lesson: Lesson; date: string } | null>(null);
  const [choosing, setChoosing] = useState(false);

  if (!snapshot) {
    return <Body>{problem ? <Txt style={{ margin: 20, color: th.ink2 }}>{t.loadFailedText}</Txt> : <KidsLoader title={t.loadingData} text={t.loadingWait} />}</Body>;
  }

  const today = iso(now);
  const time = clock(now);
  // The school days of the three loaded weeks: the last, this and the next.
  const first = monday(now);
  first.setDate(first.getDate() - 7);
  const all = Array.from({ length: 15 }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth(), first.getDate() + Math.floor(i / 5) * 7 + (i % 5))));
  // Today; at the weekend, the school day that comes next.
  const auto = all.find((d) => d >= today) ?? all[14];
  const shown = picked ?? auto;
  const at = all.indexOf(shown);
  const days = all.slice(at - (at % 5), at - (at % 5) + 5);
  // After school the next day is shown by itself, marked "jutro".
  const ahead = picked === null && shown > today;
  const tomorrow = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  const lessons = snapshot.timetable[shown] ?? [];
  const m: Moment = shown === today ? moment(lessons, now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60) : { kind: 'none' };

  const unread = snapshot.notices.filter((n) => !n.wasRead).length;
  const semester = snapshot.student.endFirstSemester && today > snapshot.student.endFirstSemester ? 2 : 1;
  const todo = snapshot.assignments.filter((a) => a.dueDate >= today).length + snapshot.events.filter((e) => e.date >= today).length;
  const missed = snapshot.attendances.filter((a) => !a.presence && a.semester === semester && unexcused(a.type)).length;

  // What is left for the plan between the two rows above it and the tab bar.
  const room = height - (insets.top + 6) - 40 - 10 - 56 - 10 - (insets.bottom + 78) - (problem ? 50 : 0);
  // 56 is what fits eight lessons and a break without scrolling; days with
  // fewer lessons keep the same card.
  const rowH = Math.max(48, Math.min(56, Math.floor((room - (m.kind === 'break' ? 26 + GAP : 0)) / Math.max(lessons.length, 1)) - GAP));

  const d0 = day(days[0]);
  const d4 = day(days[4]);
  const month = (d: Date) => d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
  const range = d0.getMonth() === d4.getMonth() ? `${d0.getDate()}–${month(d4)}` : `${month(d0)} – ${month(d4)}`;
  const nav = (icon: IconName, to: string | undefined) => (
    <Pressable disabled={!to} onPress={() => setPicked(to as string)} hitSlop={6} style={{ width: 48, alignItems: 'center', justifyContent: 'center', opacity: to ? 1 : 0.3 }}>
      <Ionicons name={icon} size={22} color={th.ink} />
    </Pressable>
  );
  const chip = (icon: IconName | 'missed' | 'notebook', count: number, label: string, onPress: () => void) => (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20 }}>
      {icon === 'missed' ? (
        // The calendar of the plan with its dates crossed out: a day missed.
        <View accessibilityLabel={label} style={{ width: 19, height: 19 }}>
          <Ionicons name="calendar-clear-outline" size={19} color={th.ink} style={{ position: 'absolute' }} />
          {['45deg', '-45deg'].map((angle) => (
            <View key={angle} style={{ position: 'absolute', left: 9.5 - 3.3, top: 11.6 - 0.6, width: 6.6, height: 1.2, borderRadius: 1, backgroundColor: th.ink, transform: [{ rotate: angle }] }} />
          ))}
        </View>
      ) : icon === 'notebook' ? (
        <View accessibilityLabel={label}>
          <Drawn name="notebook" size={19} color={th.ink} />
        </View>
      ) : (
        <Ionicons name={icon} size={19} color={th.ink} accessibilityLabel={label} />
      )}
      {count ? <Txt style={{ fontSize: 14, fontWeight: '800', color: th.cat.g.fg }}>{count}</Txt> : null}
    </Card>
  );

  const head = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16 }}>
        {chip('megaphone-outline', unread, t.notices, () => push({ name: 'notices' }))}
        {chip('missed', missed, t.attendance, () => push({ name: 'attendance' }))}
        {chip('notebook', todo, t.homework, () => push({ name: 'tasks' }))}
        <Card onPress={kids.length > 1 ? () => setChoosing(true) : undefined} style={{ marginLeft: 'auto', flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingLeft: 5, paddingRight: 12, borderRadius: 20 }}>
          <KidPhoto kid={kids.find((k) => k.username === username)} name={snapshot.student.firstName} size={30} />
          <Txt numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: '700' }}>{[snapshot.student.firstName, snapshot.student.className].filter(Boolean).join(' · ')}</Txt>
          {kids.length > 1 ? <Ionicons name="chevron-down" size={14} color={th.ink2} /> : null}
        </Card>
      </View>

      {problem ? (
        <Card style={{ marginHorizontal: 16, marginTop: 10, height: 40, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="cloud-offline-outline" size={18} color={th.cat.t.fg} />
          <Txt numberOfLines={1} style={{ flex: 1, fontSize: 12, color: th.ink2 }}>{`${problem === 'network' ? t.offlineTitle : t.problemTitle} · ${t.offlineData} ${when(`${iso(new Date(snapshot.fetchedAt))} ${clock(new Date(snapshot.fetchedAt))}`)} · ${problemDetail}`}</Txt>
          <Pressable onPress={() => void refresh()} hitSlop={10}>
            <Txt style={{ color: th.accent, fontWeight: '800', fontSize: 13 }}>{t.retry}</Txt>
          </Pressable>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 16, marginTop: 10, height: 56 }}>
        {week ? (
          <>
            {nav('chevron-back', all[at - 5])}
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Txt numberOfLines={1} style={{ fontSize: 16, fontWeight: '800' }}>{range}</Txt>
            </View>
            {nav('chevron-forward', all[at + 5])}
          </>
        ) : (
          days.map((d) => {
            const on = d === shown;
            const list = snapshot.timetable[d] ?? [];
            return (
              <Pressable key={d} onPress={() => setPicked(d)} accessibilityState={{ selected: on }} style={{ flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on && !GLASS ? th.accentSoft : 'transparent' }}>
                {on ? <Glass radius={18} tint={th.accentSoft} /> : null}
                <Txt numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', color: on && ahead && d === tomorrow ? th.cat.g.fg : d === today ? th.accent : th.ink2 }}>{on && ahead && d === tomorrow ? t.tomorrow : weekday(day(d))}</Txt>
                <Txt style={{ fontSize: 18, lineHeight: 22, fontWeight: '800' }}>{day(d).getDate()}</Txt>
                <View style={{ flexDirection: 'row', gap: 3, height: 5, marginTop: 1 }}>
                  {snapshot.events.some((e) => e.date === d) ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: th.cat.t.fg }} /> : null}
                  {list.some((l) => l.canceled || l.substitution) ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: th.cat.m.fg }} /> : null}
                </View>
              </Pressable>
            );
          })
        )}
        <WeekToggle on={week} onPress={() => setWeek(!week)} />
      </View>
    </>
  );

  return (
    <>
      <Body head={head} swipe={week ? { value: Math.floor(at / 5), count: 3, onChange: (w) => setPicked(all[w * 5 + (at % 5)]) } : { value: at, count: 15, onChange: (i) => setPicked(all[i]) }}>
        {week ? (
          <WeekTable days={days} timetable={snapshot.timetable} events={snapshot.events} today={today} room={room} onDay={(d) => (setPicked(d), setWeek(false))} />
        ) : (
          <View style={{ marginHorizontal: 16, marginTop: 10, gap: GAP }}>
            {lessons.map((l, index) => (
              <React.Fragment key={`${l.no}-${index}`}>
                {m.kind === 'break' && m.index === index ? <BreakRow m={m} /> : null}
                <LessonRow
                  lesson={l} h={rowH} live={m.kind === 'lesson' && m.index === index ? m : null}
                  dim={shown < today || (shown === today && l.to !== '' && l.to <= time)}
                  test={testFor(l, lessons, snapshot.events, shown)} grades={gradesFor(l, snapshot.grades, shown)}
                  onPress={() => (void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), setOpen({ lesson: l, date: shown }))}
                />
              </React.Fragment>
            ))}
          </View>
        )}
        {!week && lessons.length === 0 ? <Center cat="p" icon="calendar-outline" title={t.noLessonsTitle} text={t.noLessonsDay} /> : null}
      </Body>

      <Sheet visible={open !== null} onClose={() => setOpen(null)}>
        {open ? <LessonDetails lesson={open.lesson} date={open.date} test={testFor(open.lesson, snapshot.timetable[open.date] ?? [], snapshot.events, open.date)} grades={snapshot.grades} /> : null}
      </Sheet>

      <Sheet visible={choosing} onClose={() => setChoosing(false)}>
        <View style={{ paddingHorizontal: 22 }}>
          {kids.map((kid) => (
            <Pressable key={kid.username} onPress={() => (setChoosing(false), void switchKid(kid.username))} style={{ height: 60, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <KidPhoto kid={kid} size={42} />
              <Txt numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '700' }}>{kid.name}</Txt>
              {kid.username === username ? <Ionicons name="checkmark-circle" size={22} color={th.accent} /> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}

// The subject's sign; a language carries its short name inside the bubble.
function SubjectIcon({ subject, size, color }: { subject: string; size: number; color?: string }) {
  const th = useTheme();
  const lk = look(subject);
  const ink = color ?? th.cat[lk.cat].fg;
  if (isDrawn(lk.icon)) return <Drawn name={lk.icon} size={size} color={ink} />;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={lk.icon as IconName} size={size} color={ink} style={{ position: 'absolute' }} />
      {lk.tag && size >= 20 ? <Txt style={{ fontSize: size * (lk.tag.length > 2 ? 0.26 : 0.32), lineHeight: size * 0.4, marginBottom: size * 0.1, fontWeight: '800', letterSpacing: -0.2, color: ink }}>{lk.tag}</Txt> : null}
    </View>
  );
}

// The glass switch between the day and the week. While the week is open
// the dates of the calendar become the lines of a list, since the next tap
// goes back to the lessons.
function WeekToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  const th = useTheme();
  const turn = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: on ? 1 : 0, duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }).start();
  }, [on, turn]);
  const line = (top: number) => (
    <Animated.View style={{ position: 'absolute', left: 5.7, top, width: 9.6, height: 1.4, borderRadius: 1, backgroundColor: th.ink, transform: [{ scaleX: turn.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }] }} />
  );
  return (
    <Card onPress={onPress} style={{ width: 48, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View accessibilityRole="button" accessibilityLabel={on ? t.day : t.week} style={{ width: 21, height: 21 }}>
        <Animated.View style={{ position: 'absolute', opacity: turn.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
          <Ionicons name="calendar-outline" size={21} color={th.ink} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', width: 21, height: 21, opacity: turn.interpolate({ inputRange: [0.2, 0.8], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
          <Ionicons name="calendar-clear-outline" size={21} color={th.ink} style={{ position: 'absolute' }} />
          {line(10.4)}
          {line(14)}
        </Animated.View>
      </View>
    </Card>
  );
}

function Mark({ cat, icon, children }: { cat: Cat; icon?: IconName; children: string }) {
  const th = useTheme();
  return (
    <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: th.cat[cat].bg, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      {icon ? <Ionicons name={icon} size={11} color={th.cat[cat].fg} /> : null}
      <Txt style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 0.3, color: th.cat[cat].fg }}>{children.toUpperCase()}</Txt>
    </View>
  );
}

function GradeTile({ grade, size }: { grade: Grade; size: number }) {
  const th = useTheme();
  const tone = isBadGrade(grade.value) ? th.cat.t : th.cat.g;
  return (
    <View style={{ minWidth: size, height: size, paddingHorizontal: size / 6, borderRadius: size / 3.2, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt style={{ fontSize: size * 0.52, fontWeight: '800', letterSpacing: -0.4, color: tone.fg }}>{grade.value}</Txt>
    </View>
  );
}

// The outline of the running lesson breathes: it glows up and fades again.
// The outline of the lesson going on, with the line that closes its filled
// part: one shape, breathing as one.
function Ring({ color, part }: { color: string; part: number }) {
  const glow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (!alive || reduced) return;
        const half = (toValue: number) => Animated.timing(glow, { toValue, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
        loop = Animated.loop(Animated.sequence([half(0.3), half(1)]));
        loop.start();
      });
    return () => {
      alive = false;
      loop?.stop();
    };
  }, [glow]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 18, borderWidth: 2, borderColor: color, opacity: glow }]}>
      <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden' }}>
        {/* Over the fill a faint line would still read as a line, so this one goes out completely. */}
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: `${(part * 100).toFixed(1)}%` as `${number}%`, width: 2, marginLeft: -2, backgroundColor: color, opacity: glow.interpolate({ inputRange: [0.3, 1], outputRange: [0, 1] }) }} />
      </View>
    </Animated.View>
  );
}

function LessonRow({ lesson, h, live, dim, test, grades, onPress }: { lesson: Lesson; h: number; live: Extract<Moment, { kind: 'lesson' }> | null; dim: boolean; test?: SchoolEvent; grades: Grade[]; onPress: () => void }) {
  const th = useTheme();
  const lk = look(lesson.subject);
  const tone = th.cat[lk.cat];
  const swapped = Boolean(lesson.was) && lesson.was !== lesson.subject;
  const name = { fontSize: 17, lineHeight: 22, fontWeight: '600' as const, letterSpacing: 0.2 };
  const inner = (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, opacity: dim ? 0.5 : 1 }}>
      {swapped && !lesson.canceled ? (
        // The planned subject in one corner, the one held instead in the other.
        <View style={{ width: 32, height: 32 }}>
          <View style={{ position: 'absolute', left: 0, top: 0 }}>
            <SubjectIcon subject={lesson.was} size={15} />
          </View>
          <View style={{ position: 'absolute', right: 0, bottom: 0 }}>
            <SubjectIcon subject={lesson.subject} size={18} color={tone.fg} />
          </View>
          <View style={{ position: 'absolute' }}>
            <SwapArrows size={32} color={th.ink2} />
          </View>
        </View>
      ) : (
        <SubjectIcon subject={lesson.subject} size={32} color={lesson.canceled ? th.ink3 : tone.fg} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1} adjustsFontSizeToFit={swapped} minimumFontScale={0.7} style={[name, lesson.canceled && { color: th.ink2, textDecorationLine: 'line-through' }]}>
          {swapped ? <Txt style={[name, { color: th.ink3, textDecorationLine: 'line-through' }]}>{lesson.was.toUpperCase()}</Txt> : null}
          {swapped ? ' → ' : ''}
          {lesson.subject.toUpperCase()}
        </Txt>
        {/* Time and room on the left, what is special about the lesson on the right. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 22 }}>
          <Txt numberOfLines={1} style={{ flex: 1, fontSize: 15, lineHeight: 19, color: th.ink2 }}>{[span(lesson), lesson.room ? `s. ${lesson.room}` : ''].filter(Boolean).join(' · ')}</Txt>
          {lesson.canceled ? <Mark cat="t">{t.odwolana}</Mark> : null}
          {test ? <Mark cat="t" icon="pencil">{(test.category || t.tests).trim().split(/\s+/)[0]}</Mark> : null}
          {lesson.substitution && !lesson.canceled && !swapped ? <Mark cat="m">{t.substitution}</Mark> : null}
        </View>
      </View>
      {live ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Txt style={{ fontSize: 18, lineHeight: 21, fontWeight: '800' }}>{`${live.left} ${t.min}`}</Txt>
          <Txt style={{ fontSize: 10, lineHeight: 13, color: th.ink2, fontWeight: '600' }}>{t.toBell}</Txt>
        </View>
      ) : (
        grades.slice(0, 2).map((g) => <GradeTile key={g.id} grade={g} size={26} />)
      )}
    </View>
  );
  const box = { height: h, borderRadius: 18, paddingLeft: 12, paddingRight: 10, flexDirection: 'row' as const, alignItems: 'center' as const };
  if (lesson.canceled) return <Pressable onPress={onPress} style={[box, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: th.ink3 }]}>{inner}</Pressable>;
  return (
    <Card onPress={onPress} style={[box, live && { overflow: 'hidden' }]}>
      {live ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, borderRadius: 16, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(live.part * 100).toFixed(1)}%` as `${number}%`, backgroundColor: `${tone.fg}55` }} />
          </View>
          <Ring color={tone.fg} part={live.part} />
        </>
      ) : null}
      {inner}
    </Card>
  );
}

// Between two lessons, and in the hour before the first one.
function BreakRow({ m }: { m: Extract<Moment, { kind: 'break' }> }) {
  const th = useTheme();
  return (
    <View style={{ height: 26, borderRadius: 13, overflow: 'hidden', backgroundColor: GLASS ? 'transparent' : th.track, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12 }}>
      <Glass radius={13} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(m.part * 100).toFixed(1)}%` as `${number}%`, backgroundColor: th.accentSoft }} />
      {/* As wide as a subject icon, so the clock stands on the same axis. */}
      <View style={{ width: 32, alignItems: 'center' }}>
        <Ionicons name="time-outline" size={16} color={th.accent} />
      </View>
      <Txt style={{ flex: 1, fontSize: 12, fontWeight: '800', color: th.accent }}>{m.first ? t.beforeLessons : t.breakNow}</Txt>
      <Txt style={{ fontSize: 12, fontWeight: '700' }}>{`${m.left} ${t.min} ${t.toLesson}`}</Txt>
    </View>
  );
}

// The week as the school's own timetable: lessons down, days across. Only
// what is out of the ordinary is coloured, and listed in words below.
function WeekTable({ days, timetable, events, today, room, onDay }: { days: string[]; timetable: Record<string, Lesson[]>; events: SchoolEvent[]; today: string; room: number; onDay: (date: string) => void }) {
  const th = useTheme();
  const numbers = [...new Set(days.flatMap((d) => (timetable[d] ?? []).map((l) => l.no ?? 0)))].sort((a, b) => a - b);
  const notes = days.flatMap((d) =>
    (timetable[d] ?? []).flatMap((l): { d: string; l: Lesson; cat: Cat | null; text: string }[] => {
      const test = testFor(l, timetable[d], events, d);
      if (l.canceled) return [{ d, l, cat: null, text: `${l.subject} — ${t.odwolana}` }];
      if (test) return [{ d, l, cat: 't', text: `${l.subject} — ${(test.category || t.tests).toLowerCase()}` }];
      if (l.substitution) return [{ d, l, cat: 'm', text: l.was && l.was !== l.subject ? `${l.subject} ${t.instead}: ${l.was}` : `${l.subject} — ${t.substitution}` }];
      return [];
    }),
  );
  // What is still ahead first; no more than fits under the table.
  const listed = [...notes.filter((n) => n.d >= today), ...notes.filter((n) => n.d < today)].slice(0, 5);
  const cellH = Math.max(24, Math.min(36, Math.floor((room - 16 - 44 - listed.length * 28 - 10) / Math.max(numbers.length, 1)) - 4));
  return (
    <>
      <Card style={{ marginHorizontal: 16, marginTop: 10, padding: 8, borderRadius: 18 }}>
        <View style={{ flexDirection: 'row', gap: 4, height: 40, marginBottom: 4 }}>
          <View style={{ width: 30 }} />
          {days.map((d) => (
            <Pressable key={d} onPress={() => onDay(d)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: 10, lineHeight: 13, fontWeight: '700', color: th.ink2 }}>{weekday(day(d))}</Txt>
              <View style={{ minWidth: 24, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: d === today ? th.accent : 'transparent' }}>
                <Txt style={{ fontSize: 13, fontWeight: '800', color: d === today ? '#fff' : th.ink }}>{day(d).getDate()}</Txt>
              </View>
            </Pressable>
          ))}
        </View>
        {numbers.map((no) => {
          const any = days.map((d) => (timetable[d] ?? []).find((l) => (l.no ?? 0) === no)).find(Boolean);
          return (
            <View key={no} style={{ flexDirection: 'row', gap: 4, marginBottom: 4, alignItems: 'center' }}>
              <View style={{ width: 30, alignItems: 'center' }}>
                <Txt style={{ fontSize: 12, lineHeight: 14, fontWeight: '800', color: th.ink2 }}>{no}</Txt>
                <Txt style={{ fontSize: 8, lineHeight: 10, color: th.ink3 }}>{any ? hm(any.from) : ''}</Txt>
              </View>
              {days.map((d) => {
                const l = (timetable[d] ?? []).find((x) => (x.no ?? 0) === no);
                if (!l) return <View key={d} style={{ flex: 1, height: cellH }} />;
                const test = testFor(l, timetable[d], events, d);
                const tone = th.cat[look(l.subject).cat];
                return (
                  <Pressable
                    key={d} onPress={() => onDay(d)}
                    style={[
                      { flex: 1, height: cellH, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: th.track },
                      l.canceled ? { backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: th.ink3 } : test ? { backgroundColor: th.cat.t.bg, borderWidth: 1.5, borderColor: th.cat.t.fg } : l.substitution ? { borderWidth: 1.5, borderColor: th.cat.m.fg } : null,
                    ]}
                  >
                    {cellH >= 32 ? <SubjectIcon subject={l.subject} size={11} color={l.canceled ? th.ink3 : tone.fg} /> : null}
                    <Txt numberOfLines={1} style={{ fontSize: 10, lineHeight: 12, fontWeight: '700', color: l.canceled ? th.ink3 : th.ink, textDecorationLine: l.canceled ? 'line-through' : 'none' }}>{abbr(l.subject)}</Txt>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
        {numbers.length === 0 ? (
          // The same sign as on a day without lessons, only inside the calendar.
          <View style={{ marginTop: -50, paddingBottom: 40 }}>
            <Center cat="p" icon="calendar-outline" title={t.noLessonsTitle} text={t.noLessonsWeek} />
          </View>
        ) : null}
      </Card>
      <View style={{ marginHorizontal: 22, marginTop: 10 }}>
        {listed.map(({ d, l, cat, text }, index) => (
          <Pressable key={`${d}-${l.no}-${index}`} onPress={() => onDay(d)} style={{ height: 28, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[{ width: 8, height: 8, borderRadius: 4 }, cat ? { backgroundColor: th.cat[cat].fg } : { borderWidth: 1.5, borderStyle: 'dashed', borderColor: th.ink3 }]} />
            <Txt style={{ width: 28, fontSize: 12, fontWeight: '700', color: th.ink2 }}>{weekday(day(d))}</Txt>
            <Txt numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: '600' }}>{text}</Txt>
            <Txt style={{ fontSize: 12, color: th.ink2 }}>{hm(l.from)}</Txt>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function LessonDetails({ lesson, date, test, grades }: { lesson: Lesson; date: string; test?: SchoolEvent; grades: Grade[] }) {
  const th = useTheme();
  const lk = look(lesson.subject);
  const latest = grades.filter((g) => !g.final && g.subject === lesson.subject).sort((a, b) => b.addDate.localeCompare(a.addDate)).slice(0, 7);
  const line = (icon: IconName, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 32 }}>
      <Ionicons name={icon} size={18} color={th.ink2} />
      <Txt style={{ flex: 1, fontSize: 16 }}>{text}</Txt>
    </View>
  );
  const note = (cat: Cat, title: string, text: string) => (
    <View style={{ marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: th.cat[cat].bg }}>
      <Txt style={{ fontSize: 15, fontWeight: '800', color: th.cat[cat].fg }}>{title}</Txt>
      {text ? <Txt style={{ fontSize: 15, lineHeight: 21, fontWeight: '400', marginTop: 3 }}>{text}</Txt> : null}
    </View>
  );
  return (
    <View style={{ paddingHorizontal: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
        <SubjectIcon subject={lesson.subject} size={32} />
        <Txt style={{ flex: 1, fontSize: 20, lineHeight: 24, fontWeight: '800', letterSpacing: 0.2 }}>{lesson.subject.toUpperCase()}</Txt>
      </View>
      {line('time-outline', `${shortDate(day(date))} · ${span(lesson)}`)}
      {lesson.room ? line('location-outline', `${t.room} ${lesson.room}`) : null}
      {lesson.teacher ? line('person-outline', lesson.teacher) : null}
      {lesson.canceled ? note('t', t.canceled, '') : null}
      {!lesson.canceled && lesson.substitution ? note('m', lesson.was && lesson.was !== lesson.subject ? `${lesson.subject} ${t.instead}: ${lesson.was}` : t.substitution, lesson.note) : null}
      {test ? note('t', test.category || t.tests, test.content) : null}
      {latest.length ? (
        <>
          <Txt style={{ marginTop: 16, marginBottom: 8, fontSize: 13, fontWeight: '700', color: th.ink2 }}>{t.gradesHere}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {latest.map((g) => <GradeTile key={g.id} grade={g} size={36} />)}
          </View>
        </>
      ) : null}
    </View>
  );
}
