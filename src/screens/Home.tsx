import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, View } from 'react-native';

import { clock, longDate, parseDate, weekday, when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { isBadGrade, type Lesson } from '../librus/parse';
import { KidsLoader } from '../Mascot';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { Body, Card, Head, Pill, Row, StudentChip, Tile, Txt, s, Glass } from '../ui';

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
  const { snapshot, problem, problemDetail, refresh, push, setTab } = useApp();
  const now = new Date();
  if (!snapshot) {
    return (
      <Body>
        <Head title={t.today} sub={longDate(now)} />
        {problem ? <Txt style={{ margin: 20, color: th.ink2 }}>{t.loadFailedText}</Txt> : <KidsLoader title={t.loadingData} text={t.loadingWait} />}
      </Body>
    );
  }

  const today = iso(now);
  const next = nextLesson(snapshot.timetable, now);
  const latest = snapshot.grades.filter((g) => !g.final).sort((a, b) => b.addDate.localeCompare(a.addDate)).slice(0, 4);
  const upcoming = Object.keys(snapshot.timetable).filter((d) => d >= today).sort().slice(0, 7);
  const changed = upcoming.flatMap((d) => snapshot.timetable[d]).filter((l) => l.canceled || l.substitution);
  const changes = changed.length;
  const tasks = snapshot.assignments.filter((a) => a.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const tests = snapshot.events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const newNotices = snapshot.notices.filter((n) => !n.wasRead);
  // Absences and late arrivals of the current semester.
  const semester = snapshot.student.endFirstSemester && today > snapshot.student.endFirstSemester ? 2 : 1;
  const missed = snapshot.attendances.filter((a) => !a.presence && a.semester === semester);
  const absent = missed.filter((a) => /nieobecno/i.test(a.type)).length;
  const lateCount = missed.filter((a) => /sp[oó][zź]n/i.test(a.type)).length;
  // Today's lessons, or the next school day's once today is over.
  const planDay = Object.keys(snapshot.timetable).sort().find((d) => d >= today && snapshot.timetable[d].some((l) => !l.canceled && (d > today || l.to > clock(now))));
  const planLessons = planDay ? snapshot.timetable[planDay].filter((l) => !l.canceled) : [];
  const planShort = planLessons.length ? `${planLessons[0].from}–${planLessons[planLessons.length - 1].to}` : t.noLessons;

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
            <Txt style={{ fontSize: 11, color: th.ink2 }}>{problemDetail}</Txt>
          </View>
          <Pressable onPress={() => void refresh()} hitSlop={10}>
            <Txt style={{ color: th.accent, fontWeight: '800', fontSize: 14 }}>{t.retry}</Txt>
          </Pressable>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: 14, height: 132 }}>
        <Pressable style={{ flex: 1.12 }} onPress={() => push({ name: 'plan' })}>
          <LinearGradient colors={th.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 26, paddingHorizontal: 16, justifyContent: 'center' }}>
            <Glass radius={26} clear />
            <Txt style={{ color: '#fff', opacity: 0.85, fontSize: 13, fontWeight: '700' }}>{t.nextLesson}</Txt>
            {next ? (
              <>
                <Txt numberOfLines={1} adjustsFontSizeToFit style={{ color: '#fff', fontSize: 40, lineHeight: 44, marginTop: 2, fontWeight: '800', letterSpacing: -1.2 }}>{next.lesson.from}</Txt>
                <Txt numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{next.lesson.subject}</Txt>
                <Txt numberOfLines={1} style={{ color: '#fff', opacity: 0.82, fontSize: 13 }}>{nextSub}</Txt>
              </>
            ) : (
              <>
                <Txt style={{ color: '#fff', fontSize: 22, marginTop: 6, fontWeight: '800' }}>{t.noLessons}</Txt>
                <Txt style={{ color: '#fff', opacity: 0.82, fontSize: 13 }}>{t.noLessonsSoon}</Txt>
              </>
            )}
          </LinearGradient>
        </Pressable>
        <View style={{ flex: 1, gap: 10 }}>
          <Pressable style={{ flex: 1.25 }} onPress={() => setTab(1)}>
            <LinearGradient colors={th.amber} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', gap: 6 }}>
              <Glass radius={22} clear />
              <Txt style={{ color: th.amberInk, opacity: 0.8, fontSize: 13, fontWeight: '700' }}>{t.recentGrades}</Txt>
              {latest.length === 0 ? (
                <Txt style={{ color: th.amberInk, fontSize: 15, fontWeight: '700' }}>{t.noGrades}</Txt>
              ) : (
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {latest.map((g) => {
                    const bad = isBadGrade(g.value);
                    return (
                      <View key={g.id} style={{ minWidth: 30, height: 30, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: bad ? '#fff' : 'rgba(255,255,255,0.45)' }}>
                        <Txt style={{ color: bad ? '#d92d20' : th.amberInk, fontSize: 15, fontWeight: '800', letterSpacing: -0.4 }}>{g.value}</Txt>
                      </View>
                    );
                  })}
                </View>
              )}
            </LinearGradient>
          </Pressable>
          <Card onPress={() => push({ name: 'plan' })} style={{ flex: 1, borderRadius: 22, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Tile cat="p" icon="calendar-outline" size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt numberOfLines={1} style={{ fontSize: 14, fontWeight: '700' }}>{t.plan}</Txt>
              <Txt numberOfLines={1} style={{ fontSize: 12, color: th.ink2, fontWeight: '500' }}>{planShort}</Txt>
            </View>
          </Card>
        </View>
      </View>

      <View style={s.list}>
        <Row
          cat="h" icon="checkbox-outline" title={t.homework} onPress={() => push({ name: 'tasks' })}
          sub={tasks.length ? `${tasks.length} ${t.toDo} · ${tasks[0].topic}` : t.nothingToDo}
          right={tasks.length ? <Pill cat="h">{tasks.length}</Pill> : null}
        />
        <Row
          cat="t" icon="pencil-outline" title={t.tests} onPress={() => push({ name: 'tests' })}
          sub={tests.length ? `${tests[0].subject || tests[0].category} · ${when(tests[0].date)}` : t.noTests}
          right={tests.length ? <Pill cat="t">{tests.length}</Pill> : null}
        />
        <Row
          cat="m" icon="swap-horizontal-outline" title={t.planChanges} onPress={() => push({ name: 'changes' })}
          sub={changes ? `${changed[0].subject} · ${changed[0].canceled ? t.canceled.toLowerCase() : t.substitution}` : t.noChanges}
          right={changes ? <Pill cat="m">{changes}</Pill> : null}
        />
        <Row
          cat="o" icon="megaphone-outline" title={t.notices} onPress={() => push({ name: 'notices' })}
          sub={newNotices.length ? newNotices[0].subject : t.noNotices}
          right={newNotices.length ? <Pill cat="o">{newNotices.length}</Pill> : null}
        />
        <Row
          cat="g" icon="person-outline" title={t.attendance} onPress={() => push({ name: 'attendance' })}
          sub={absent || lateCount ? `${absent} ${t.absences} · ${lateCount} ${t.late}` : t.noAbsencesShort}
          right={absent ? <Pill cat="t">{absent}</Pill> : null}
        />
      </View>
    </Body>
  );
}
