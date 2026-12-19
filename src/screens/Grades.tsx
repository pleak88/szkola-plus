import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { average, isBadGrade, summaryGrade, type Grade } from '../librus/parse';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { Body, Card, Center, Chevron, Head, Seg, Sheet, StudentChip, Txt, tapped } from '../ui';

function Chip({ grade, fresh, big }: { grade: Grade; fresh: boolean; big?: boolean }) {
  const th = useTheme();
  const size = big ? 46 : 30;
  const box = { width: size, height: size, borderRadius: size / 3, alignItems: 'center' as const, justifyContent: 'center' as const };
  const bad = isBadGrade(grade.value);
  const label = <Txt style={{ fontSize: big ? 21 : 18, fontWeight: '800', letterSpacing: -0.5, color: bad ? th.cat.t.fg : fresh || big ? th.amberInk : th.ink }}>{grade.value}</Txt>;
  if (bad) return <View style={[box, { backgroundColor: th.cat.t.bg }, fresh && !big && { borderWidth: 2, borderColor: th.accent }]}>{label}</View>;
  if (!fresh && !big) return <View style={[box, { backgroundColor: th.track }]}>{label}</View>;
  return (
    <LinearGradient colors={th.amber} style={[box, fresh && !big && { borderWidth: 2, borderColor: th.accent }]}>
      {label}
    </LinearGradient>
  );
}

export function Grades() {
  const th = useTheme();
  const { snapshot, seenGrades, markGradesSeen } = useApp();
  const current = snapshot && snapshot.student.endFirstSemester && iso(new Date()) > snapshot.student.endFirstSemester ? 1 : 0;
  const [semester, setSemester] = useState(current);
  const [open, setOpen] = useState<string | null>(null);

  // Leaving the tab marks what was shown as seen.
  useEffect(() => markGradesSeen, []); // eslint-disable-line react-hooks/exhaustive-deps

  const subjects = useMemo(() => {
    const map = new Map<string, Grade[]>();
    for (const g of snapshot?.grades ?? []) {
      if (g.semester !== semester + 1) continue;
      const key = g.subject || '—';
      map.set(key, [...(map.get(key) ?? []), g]);
    }
    return [...map.entries()]
      .map(([name, list]) => ({ name, list: list.sort((a, b) => b.addDate.localeCompare(a.addDate)) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }, [snapshot, semester]);

  const opened = subjects.find((x) => x.name === open);

  return (
    <Body
      swipe={{ value: semester, count: 2, onChange: setSemester }}
      head={
        <>
        <Head title={t.tabGrades} right={<StudentChip />} />
        <Seg options={[`${t.semester} 1`, `${t.semester} 2`]} value={semester} onChange={setSemester} />
        </>
      }
    >
      {!snapshot ? (
        <Txt style={{ margin: 20, color: th.ink2 }}>{t.loading}</Txt>
      ) : subjects.length === 0 ? (
        <Center cat="g" icon="star-outline" title={t.noGrades} text={t.noGradesText} />
      ) : (
        <Card style={{ marginHorizontal: 16, marginTop: 14, paddingHorizontal: 14, paddingVertical: 5 }}>
          {subjects.map((subject, index) => {
            const avg = average(subject.list);
            const summary = summaryGrade(subject.list);
            const tone = summary && isBadGrade(summary.value) ? th.cat.t.fg : th.accent;
            return (
              <Pressable
                key={subject.name}
                onPress={() => tapped() && setOpen(subject.name)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 45, borderTopWidth: index ? 1 : 0, borderTopColor: th.line }}
              >
                <Txt numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '700' }}>{subject.name}</Txt>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {subject.list.filter((g) => !g.final).slice(0, 4).map((g) => <Chip key={g.id} grade={g} fresh={!seenGrades.has(g.id)} />)}
                </View>
                {summary ? (
                  // The proposed grade in an outline, the issued one filled.
                  <View style={{ width: 40, alignItems: 'flex-end' }}>
                    <View style={{ minWidth: 30, height: 30, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: tone, backgroundColor: summary.kind === 'issued' ? tone : 'transparent' }}>
                      <Txt style={{ fontSize: 18, fontWeight: '800', color: summary.kind === 'issued' ? th.solid : tone }}>{summary.value}</Txt>
                    </View>
                  </View>
                ) : (
                  <Txt style={{ width: 40, textAlign: 'right', fontSize: 15, fontWeight: avg === null ? '600' : '800', color: avg === null ? th.ink3 : avg < 3 ? th.cat.t.fg : th.ink }}>
                    {avg === null ? '–' : avg.toFixed(2).replace('.', ',')}
                  </Txt>
                )}
                <Chevron />
              </Pressable>
            );
          })}
        </Card>
      )}

      <Sheet visible={opened !== undefined} onClose={() => setOpen(null)}>
        {opened ? (
          <ScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Txt style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{opened.name}</Txt>
            <Txt style={{ color: (average(opened.list) ?? 6) < 3 ? th.cat.t.fg : th.ink2, marginBottom: 6 }}>
              {[
                summaryGrade(opened.list) ? `${summaryGrade(opened.list)?.kind === 'issued' ? t.issuedGrade : t.proposedGrade} ${summaryGrade(opened.list)?.value}` : '',
                average(opened.list) === null ? '' : `${t.average} ${(average(opened.list) as number).toFixed(2).replace('.', ',')}`,
              ].filter(Boolean).join(' · ')}
            </Txt>
            {opened.list.map((g) => (
              <View key={g.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: th.line }}>
                <Chip grade={g} fresh={!seenGrades.has(g.id)} big />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontSize: 16, fontWeight: '700' }}>{g.kind === 'issued' ? t.issuedGrade : g.kind === 'proposed' ? t.proposedGrade : g.category || t.tabGrades}</Txt>
                  <Txt style={{ fontSize: 13, color: th.ink2 }}>
                    {[when(g.addDate), g.final ? '' : `${t.weight} ${g.weight}`, g.final ? '' : g.counts ? '' : t.countsNo, g.teacher].filter(Boolean).join(' · ')}
                  </Txt>
                  {g.comments.map((c) => (
                    <Txt key={c} style={{ fontSize: 14, lineHeight: 20, marginTop: 5, fontWeight: '400' }}>{c}</Txt>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </Sheet>
    </Body>
  );
}
