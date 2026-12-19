import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { LayoutAnimation, Pressable, View } from 'react-native';

import { clock, parseDate, shortDate, weekday } from '../dates';
import { t } from '../i18n';
import { iso, monday } from '../librus/api';
import type { Lesson } from '../librus/parse';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { BackBar, Body, Card, Center, Head, Row, Seg, Tag, Txt, s } from '../ui';

// Three weeks side by side: the previous one, this one, the next one.
export function Plan() {
  const th = useTheme();
  const { snapshot } = useApp();
  const now = new Date();
  const today = iso(now);
  const weekend = now.getDay() === 6 || now.getDay() === 0;
  // On a weekend the coming week is the useful one.
  const [week, setWeek] = useState(weekend ? 2 : 1);
  const [day, setDay] = useState(weekend ? 0 : (now.getDay() + 6) % 7);
  const start = monday(now);
  start.setDate(start.getDate() + (week - 1) * 7);
  const days = [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const picked = iso(days[day]);
  const lessons = snapshot?.timetable[picked] ?? [];
  const time = clock(now);
  // Highlighted: the lesson going on now, else the next one today.
  const active = picked === today ? (lessons.find((l) => !l.canceled && l.from <= time && time < l.to) ?? lessons.find((l) => !l.canceled && l.from > time)) : undefined;

  return (
    <Body
      swipe={{ value: week, count: 3, onChange: setWeek }}
      head={
        <>
        <BackBar />
        <Head title={t.plan} />
        <Seg options={[t.weekPrev, t.weekThis, t.weekNext]} value={week} onChange={setWeek} />
        </>
      }
    >
      <View style={{ flexDirection: 'row', gap: 7, marginHorizontal: 16, marginTop: 12 }}>
        {days.map((d, index) => {
          const on = index === day;
          const inner = (
            <>
              <Txt style={{ fontSize: 12, fontWeight: '700', color: on ? 'rgba(255,255,255,0.85)' : iso(d) === today ? th.accent : th.ink2 }}>{weekday(d)}</Txt>
              <Txt style={{ fontSize: 19, fontWeight: '800', color: on ? '#fff' : th.ink }}>{d.getDate()}</Txt>
            </>
          );
          const box = { height: 64, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const };
          return (
            <Pressable key={iso(d)} style={{ flex: 1 }} onPress={() => setDay(index)}>
              {on ? <LinearGradient colors={th.hero} style={box}>{inner}</LinearGradient> : <View style={[box, { backgroundColor: th.card, borderWidth: 1, borderColor: th.edge }]}>{inner}</View>}
            </Pressable>
          );
        })}
      </View>
      <View style={[s.list, { gap: 8, marginTop: 12 }]}>
        {lessons.map((l, index) => <LessonRow key={`${l.no}-${index}`} lesson={l} now={l === active} past={l !== active && (picked < today || (picked === today && l.to !== '' && l.to <= time))} />)}
      </View>
      {lessons.length === 0 ? <Center cat="p" icon="calendar-outline" title={t.noLessonsTitle} text={t.noLessonsDay} /> : null}
    </Body>
  );
}

function short(subject: string): string {
  const words = subject.split(/\s+/).filter((w) => w.length > 1);
  return words.length > 1 ? words.map((w) => w[0].toUpperCase()).join('').slice(0, 3) : subject.slice(0, 3);
}

// The week as a grid with the changed lessons marked, then the changes as a
// list. On a weekend the coming week.
export function ChangesScreen() {
  const th = useTheme();
  const { snapshot } = useApp();
  const now = new Date();
  const today = iso(now);
  const start = monday(now);
  if (now.getDay() === 6 || now.getDay() === 0) start.setDate(start.getDate() + 7);
  const days = [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const timetable = snapshot?.timetable ?? {};
  const numbers = [...new Set(days.flatMap((d) => (timetable[iso(d)] ?? []).map((l) => l.no ?? 0)))].sort((a, b) => a - b);
  const rows = Object.keys(timetable).filter((d) => d >= today).sort().flatMap((d) => timetable[d].filter((l) => l.canceled || l.substitution).map((l) => ({ d, l })));
  return (
    <Body>
      <BackBar />
      <Head title={t.planChanges} />
      <Card style={{ marginHorizontal: 16, marginTop: 14, paddingVertical: 12, paddingRight: 10, paddingLeft: 6 }}>
        <View style={{ flexDirection: 'row', gap: 5, marginBottom: 5 }}>
          <View style={{ width: 22 }} />
          {days.map((d) => (
            <Txt key={iso(d)} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: iso(d) === today ? th.accent : th.ink2 }}>{`${weekday(d)} ${d.getDate()}`}</Txt>
          ))}
        </View>
        {numbers.map((no) => (
          <View key={no} style={{ flexDirection: 'row', gap: 5, marginBottom: 5, alignItems: 'center' }}>
            <Txt style={{ width: 22, textAlign: 'center', fontSize: 12, fontWeight: '700', color: th.ink3 }}>{no}</Txt>
            {days.map((d) => {
              const l = (timetable[iso(d)] ?? []).find((x) => (x.no ?? 0) === no);
              const tone = !l ? null : l.canceled ? th.cat.t : l.substitution ? th.cat.p : null;
              return (
                <View
                  key={iso(d)}
                  style={[
                    { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: !l || l.canceled ? 'transparent' : (tone?.bg ?? th.track) },
                    l?.canceled && { borderWidth: 1.5, borderStyle: 'dashed', borderColor: th.cat.t.fg },
                  ]}
                >
                  {l ? <Txt style={{ fontSize: 12, fontWeight: '800', color: tone?.fg ?? th.ink2, textDecorationLine: l.canceled ? 'line-through' : 'none' }}>{short(l.subject)}</Txt> : null}
                </View>
              );
            })}
          </View>
        ))}
        {numbers.length === 0 ? <Txt style={{ color: th.ink2, margin: 10 }}>{t.noLessonsDay}</Txt> : null}
      </Card>
      <View style={s.list}>
        {rows.map(({ d, l }, index) => (
          <Row
            key={`${d}-${l.no}-${index}`} cat={l.canceled ? 't' : 'p'} icon={l.canceled ? 'close-circle-outline' : 'swap-horizontal-outline'}
            title={`${shortDate(parseDate(d) ?? now)}, ${l.from}`} sub={l.canceled ? `${l.subject} · ${t.canceled.toLowerCase()}` : `${l.subject} · ${l.note || t.substitution}`}
          />
        ))}
      </View>
      {rows.length === 0 ? <Txt style={{ color: th.ink2, marginHorizontal: 22, marginTop: 4 }}>{t.noChangesText}</Txt> : null}
    </Body>
  );
}

// Homework or tests still ahead, each a screen of its own; a row opens to
// its full text on a tap.
export function TasksScreen({ tests: showTests }: { tests?: boolean }) {
  const { snapshot } = useApp();
  const now = new Date();
  const today = iso(now);
  const [opened, setOpened] = useState<number | null>(null);
  const toggle = (key: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpened(opened === key ? null : key);
  };
  const tasks = (snapshot?.assignments ?? []).filter((a) => a.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const tests = (snapshot?.events ?? []).filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <Body>
      <BackBar />
      <Head title={showTests ? t.tests : t.homework} />
      <View style={s.list}>
        {showTests
          ? tests.map((e) => (
              <Row key={e.id} wrap={opened === e.id} onPress={() => toggle(e.id)} cat="t" icon="pencil-outline" title={e.subject || e.category} sub={[e.subject ? e.category : '', e.content].filter(Boolean).join(': ')} right={<Tag cat="t">{shortDate(parseDate(e.date) ?? now)}</Tag>} />
            ))
          : tasks.map((a) => (
              <Row key={a.id} wrap={opened === a.id} onPress={() => toggle(a.id)} cat="h" icon="checkbox-outline" title={a.topic || a.text} sub={[a.teacher, a.text].filter(Boolean).join(' · ')} right={<Tag cat="h">{shortDate(parseDate(a.dueDate) ?? now)}</Tag>} />
            ))}
      </View>
      {showTests && tests.length === 0 ? <Center cat="t" icon="pencil-outline" title={t.tests} text={t.noTests} /> : null}
      {!showTests && tasks.length === 0 ? <Center cat="h" icon="checkbox-outline" title={t.homework} text={t.nothingToDo} /> : null}
    </Body>
  );
}

function LessonRow({ lesson, now, past }: { lesson: Lesson; now: boolean; past: boolean }) {
  const th = useTheme();
  const ink = now ? '#fff' : th.ink;
  const ink2 = now ? 'rgba(255,255,255,0.85)' : th.ink2;
  const inner = (
    <>
      <View style={{ width: 54, alignItems: 'center' }}>
        <Txt numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: ink }}>{lesson.from}</Txt>
        <Txt numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: ink2 }}>{lesson.to}</Txt>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1} style={[s.title, { color: lesson.canceled ? th.ink2 : ink, textDecorationLine: lesson.canceled ? 'line-through' : 'none' }]}>{lesson.subject}</Txt>
        <Txt numberOfLines={1} style={{ fontSize: 14, color: lesson.canceled ? th.cat.t.fg : ink2 }}>{lesson.canceled ? t.canceled : lesson.teacher}</Txt>
      </View>
      {lesson.substitution && !lesson.canceled ? <Tag cat="p">{t.substitution}</Tag> : null}
      {lesson.room && !lesson.canceled ? <Txt style={{ fontSize: 13, fontWeight: '700', color: ink2 }}>{`s. ${lesson.room}`}</Txt> : null}
    </>
  );
  const box = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 13, minHeight: now ? 78 : 66, paddingLeft: 14, paddingRight: 16, borderRadius: 24 };
  if (now) return <LinearGradient colors={th.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>{inner}</LinearGradient>;
  if (lesson.canceled) return <View style={[box, { borderWidth: 2, borderStyle: 'dashed', borderColor: th.cat.t.fg }]}>{inner}</View>;
  return <Card style={[box, past && { opacity: 0.8 }]}>{inner}</Card>;
}
