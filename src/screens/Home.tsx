import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, View } from 'react-native';

import { clock, longDate, parseDate, weekday, when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import type { Lesson } from '../librus/parse';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { Body, Card, Head, Pill, Row, StudentChip, Tile, Txt, s } from '../ui';

// The next lesson that has not started yet: today, else the first lesson of
// the nearest school day in the loaded two weeks.
function nextLesson(timetable: Record<string, Lesson[]>, now: Date): { lesson: Lesson; date: string } | null {
  const today = iso(now);
  const time = clock(now);
  for (const date of Object.keys(timetable).sort()) {
    if (date < today) continue;
    const lesson = timetable[date].find((l) => !l.canceled && (date > today || l.from > time));
    if (lesson) return { lesson, date };
  }
  return null;
}

export function Home() {
  const th = useTheme();
  const { snapshot, problem, refresh, push, setTab } = useApp();
  const now = new Date();
  if (!snapshot) {
    return (
      <Body>
        <Head title={t.today} sub={longDate(now)} />
        <Txt style={{ margin: 20, color: th.ink2 }}>{problem ? t.loadFailedText : t.loading}</Txt>
      </Body>
    );
  }

  const today = iso(now);
  const next = nextLesson(snapshot.timetable, now);
  const latest = snapshot.grades.filter((g) => !g.final).sort((a, b) => b.addDate.localeCompare(a.addDate)).slice(0, 2);
  const upcoming = Object.keys(snapshot.timetable).filter((d) => d >= today).sort().slice(0, 7);
  const changed = upcoming.flatMap((d) => snapshot.timetable[d]).filter((l) => l.canceled || l.substitution);
  const changes = changed.length;
  const tasks = snapshot.assignments.filter((a) => a.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const tests = snapshot.events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const newNotices = snapshot.notices.filter((n) => !n.wasRead);
  const firstUnread = snapshot.messages.inbox.find((m) => !m.read);

  let nextSub = '';
  if (next) {
    const start = parseDate(`${next.date} ${next.lesson.from}`);
    const minutes = start ? Math.round((start.getTime() - now.getTime()) / 60000) : 0;
    const place = next.lesson.room ? `${t.room} ${next.lesson.room}` : '';
    const time = next.date === today ? (minutes < 100 ? `${t.inMin} ${minutes} ${t.min}` : '') : weekday(parseDate(next.date) as Date);
    nextSub = [place, time].filter(Boolean).join(' · ');
  }

  return (
    <Body>
      <Head title={t.today} sub={longDate(now)} right={<StudentChip />} />

      {problem ? (
        <Card style={{ marginHorizontal: 16, marginTop: 14, padding: 12, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Tile cat="t" icon="cloud-offline-outline" size={40} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: '700' }}>{problem === 'network' ? t.offlineTitle : t.problemTitle}</Txt>
            <Txt style={{ fontSize: 13, color: th.ink2 }}>{`${t.offlineData} ${when(`${iso(new Date(snapshot.fetchedAt))} ${clock(new Date(snapshot.fetchedAt))}`)}`}</Txt>
          </View>
          <Pressable onPress={() => void refresh()} hitSlop={10}>
            <Txt style={{ color: th.accent, fontWeight: '800', fontSize: 14 }}>{t.retry}</Txt>
          </Pressable>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12, marginHorizontal: 16, marginTop: 16, height: 206 }}>
        <Pressable style={{ flex: 1.12 }} onPress={() => push({ name: 'plan', view: 0 })}>
          <LinearGradient colors={th.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 30, padding: 16, paddingHorizontal: 18 }}>
            <Txt style={{ color: '#fff', opacity: 0.85, fontSize: 14, fontWeight: '700' }}>{t.nextLesson}</Txt>
            <View style={{ flex: 1 }} />
            {next ? (
              <>
                <Txt numberOfLines={1} adjustsFontSizeToFit style={{ color: '#fff', fontSize: 50, lineHeight: 54, fontWeight: '800', letterSpacing: -1.5 }}>{next.lesson.from}</Txt>
                <Txt numberOfLines={1} style={{ color: '#fff', fontSize: 19, fontWeight: '700', marginTop: 4 }}>{next.lesson.subject}</Txt>
                <Txt numberOfLines={1} style={{ color: '#fff', opacity: 0.82, fontSize: 14 }}>{nextSub}</Txt>
              </>
            ) : (
              <>
                <Txt style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{t.noLessons}</Txt>
                <Txt style={{ color: '#fff', opacity: 0.82, fontSize: 14 }}>{t.noLessonsSoon}</Txt>
              </>
            )}
          </LinearGradient>
        </Pressable>
        <View style={{ flex: 1, gap: 12 }}>
          {latest.length === 0 ? (
            <Card style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ color: th.ink2 }}>{t.noGrades}</Txt>
            </Card>
          ) : (
            latest.map((g) => (
              <Pressable key={g.id} style={{ flex: 1 }} onPress={() => setTab(1)}>
                <LinearGradient colors={th.amber} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 26, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt style={{ color: th.amberInk, fontSize: 34, fontWeight: '800', letterSpacing: -1.5 }}>{g.value}</Txt>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt numberOfLines={1} style={{ color: th.amberInk, fontSize: 14, fontWeight: '700' }}>{g.subject}</Txt>
                    <Txt numberOfLines={1} style={{ color: th.amberInk, opacity: 0.78, fontSize: 12 }}>{when(g.addDate)}</Txt>
                  </View>
                </LinearGradient>
              </Pressable>
            ))
          )}
        </View>
      </View>

      <View style={s.list}>
        <Row
          cat="m" icon="mail-outline" title={t.messages} onPress={() => setTab(2)}
          sub={!snapshot.messages.available ? t.messagesOff : firstUnread ? `${firstUnread.sender}: ${firstUnread.topic}` : t.noNewMessages}
          right={snapshot.messages.unread ? <Pill cat="m">{snapshot.messages.unread}</Pill> : null}
        />
        <Row
          cat="h" icon="checkbox-outline" title={t.homework} onPress={() => push({ name: 'plan', view: 2 })}
          sub={tasks.length ? `${tasks.length} ${t.toDo} · ${tasks[0].topic}` : t.nothingToDo}
          right={tasks.length ? <Pill cat="h">{tasks.length}</Pill> : null}
        />
        <Row
          cat="t" icon="pencil-outline" title={t.tests} onPress={() => push({ name: 'plan', view: 2 })}
          sub={tests.length ? `${tests[0].subject || tests[0].category} · ${when(tests[0].date)}` : t.noTests}
          right={tests.length ? <Pill cat="t">{tests.length}</Pill> : null}
        />
        <Row
          cat="p" icon="swap-horizontal-outline" title={t.planChanges} onPress={() => push({ name: 'plan', view: 1 })}
          sub={changes ? `${changed[0].subject} · ${changed[0].canceled ? t.canceled.toLowerCase() : t.substitution}` : t.noChanges}
          right={changes ? <Pill cat="p">{changes}</Pill> : null}
        />
        <Row
          cat="o" icon="megaphone-outline" title={t.notices} onPress={() => push({ name: 'notices' })}
          sub={newNotices.length ? newNotices[0].subject : t.noNotices}
          right={newNotices.length ? <Pill cat="o">{newNotices.length}</Pill> : null}
        />
      </View>
    </Body>
  );
}
