import React, { useState } from 'react';
import { LayoutAnimation, View } from 'react-native';

import { parseDate, shortDate } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { useApp } from '../store';
import { BackBar, Body, Center, Row, Seg, Tag, s } from '../ui';

// Homework and tests still ahead, side by side; a row opens to its full
// text on a tap.
export function Tasks() {
  const { snapshot } = useApp();
  const now = new Date();
  const today = iso(now);
  const [box, setBox] = useState(0);
  const [opened, setOpened] = useState<number | null>(null);
  const toggle = (key: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpened(opened === key ? null : key);
  };
  const tasks = (snapshot?.assignments ?? []).filter((a) => a.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const tests = (snapshot?.events ?? []).filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const count = (label: string, n: number) => (n ? `${label} · ${n}` : label);
  return (
    <Body swipe={{ value: box, count: 2, onChange: setBox }} head={<><BackBar /><Seg options={[count(t.homework, tasks.length), count(t.tests, tests.length)]} value={box} onChange={setBox} /></>}>
      <View style={s.list}>
        {box === 1
          ? tests.map((e) => (
              <Row key={e.id} wrap={opened === e.id} onPress={() => toggle(e.id)} cat="t" icon="pencil-outline" title={e.subject || e.category} sub={[e.subject ? e.category : '', e.content].filter(Boolean).join(': ')} right={<Tag cat="t">{shortDate(parseDate(e.date) ?? now)}</Tag>} />
            ))
          : tasks.map((a) => (
              <Row key={a.id} wrap={opened === a.id} onPress={() => toggle(a.id)} cat="h" icon="checkbox-outline" title={a.topic || a.text} sub={[a.teacher, a.text].filter(Boolean).join(' · ')} right={<Tag cat="h">{shortDate(parseDate(a.dueDate) ?? now)}</Tag>} />
            ))}
      </View>
      {box === 1 && tests.length === 0 ? <Center cat="t" icon="pencil-outline" title={t.tests} text={t.noTests} /> : null}
      {box === 0 && tasks.length === 0 ? <Center cat="h" icon="checkbox-outline" title={t.homework} text={t.nothingToDo} /> : null}
    </Body>
  );
}
