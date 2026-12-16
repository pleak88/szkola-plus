import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { clock, parseDate, shortDate, when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { BackBar, Body, Card, Chevron, Head, Label, Pill, Row, Seg, Tag, Txt, s } from '../ui';

export function More() {
  const th = useTheme();
  const { snapshot, push } = useApp();
  const today = iso(new Date());
  const tasks = (snapshot?.assignments ?? []).filter((a) => a.dueDate >= today).length;
  const tests = (snapshot?.events ?? []).filter((e) => e.date >= today).length;
  const fresh = (snapshot?.notices ?? []).filter((n) => !n.wasRead).length;
  const student = snapshot?.student;
  const right = (cat: 'h' | 't' | 'o', n: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {n ? <Pill cat={cat}>{n}</Pill> : null}
      <Chevron />
    </View>
  );
  return (
    <Body>
      <Head title={t.more} />
      {student ? (
        <Card style={{ marginHorizontal: 16, marginTop: 14, height: 76, paddingLeft: 14, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <LinearGradient colors={th.hero} style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{student.firstName.slice(0, 1)}</Txt>
          </LinearGradient>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt numberOfLines={1} style={s.title}>{`${student.firstName} ${student.lastName}`.trim()}</Txt>
            {student.className ? <Txt style={{ fontSize: 14, color: th.ink2 }}>{`${t.klass} ${student.className}`}</Txt> : null}
          </View>
        </Card>
      ) : null}
      <View style={s.list}>
        <Row height={64} cat="p" icon="calendar-outline" title={t.plan} onPress={() => push({ name: 'plan', view: 0 })} right={<Chevron />} />
        <Row height={64} cat="h" icon="checkbox-outline" title={t.homework} onPress={() => push({ name: 'plan', view: 2 })} right={right('h', tasks)} />
        <Row height={64} cat="t" icon="pencil-outline" title={t.tests} onPress={() => push({ name: 'plan', view: 2 })} right={right('t', tests)} />
        <Row height={64} cat="g" icon="person-outline" title={t.attendance} onPress={() => push({ name: 'attendance' })} right={<Chevron />} />
        <Row height={64} cat="o" icon="megaphone-outline" title={t.notices} onPress={() => push({ name: 'notices' })} right={right('o', fresh)} />
        <Row height={64} cat="m" icon="settings-outline" title={t.settings} sub={t.settingsSub} onPress={() => push({ name: 'settings' })} right={<Chevron />} />
      </View>
    </Body>
  );
}

export function AttendanceScreen() {
  const th = useTheme();
  const { snapshot } = useApp();
  const current = snapshot && snapshot.student.endFirstSemester && iso(new Date()) > snapshot.student.endFirstSemester ? 1 : 0;
  const [semester, setSemester] = useState(current);
  const rows = (snapshot?.attendances ?? []).filter((a) => !a.presence && a.semester === semester + 1).sort((a, b) => b.date.localeCompare(a.date) || (a.lessonNo ?? 0) - (b.lessonNo ?? 0));
  const isLate = (type: string) => /sp[oó][zź]n/i.test(type);
  const isAbsence = (type: string) => /nieobecno/i.test(type);
  const stat = (n: number, label: string) => (
    <Card style={{ flex: 1, height: 92, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 22 }}>
      <Txt style={{ fontSize: 34, lineHeight: 36, fontWeight: '800', letterSpacing: -1 }}>{n}</Txt>
      <View style={{ flex: 1 }} />
      <Txt numberOfLines={1} style={{ fontSize: 13, color: th.ink2, fontWeight: '600' }}>{label}</Txt>
    </Card>
  );
  return (
    <Body>
      <BackBar />
      <Head title={t.attendance} />
      <Seg options={[`${t.semester} 1`, `${t.semester} 2`]} value={semester} onChange={setSemester} />
      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: 14 }}>
        {stat(rows.filter((a) => isAbsence(a.type)).length, t.absences)}
        {stat(rows.filter((a) => isLate(a.type)).length, t.late)}
        {stat(rows.filter((a) => !isAbsence(a.type) && !isLate(a.type)).length, t.other)}
      </View>
      <View style={s.list}>
        {rows.length === 0 ? <Txt style={{ color: th.ink2, margin: 6 }}>{t.noAbsences}</Txt> : null}
        {rows.map((a) => (
          <Row
            key={a.id} cat={isLate(a.type) ? 'g' : isAbsence(a.type) ? 't' : 'p'} icon="calendar-outline"
            title={shortDate(parseDate(a.date) ?? new Date())} sub={[a.lessonNo ? `${t.lesson} ${a.lessonNo}` : '', a.subject].filter(Boolean).join(' · ')}
            right={<Tag cat={isLate(a.type) ? 'g' : isAbsence(a.type) ? 't' : 'p'}>{a.type.toLowerCase().slice(0, 14)}</Tag>}
          />
        ))}
      </View>
      <Txt style={{ marginHorizontal: 20, marginTop: 14, fontSize: 13, lineHeight: 19, color: th.ink3 }}>{t.justifyHint}</Txt>
    </Body>
  );
}

export function NoticesScreen() {
  const th = useTheme();
  const { snapshot, markNoticeRead } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const notices = [...(snapshot?.notices ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return (
    <Body>
      <BackBar />
      <Head title={t.notices} />
      <View style={s.list}>
        {notices.length === 0 ? <Txt style={{ color: th.ink2, margin: 6 }}>{t.noNotices}</Txt> : null}
        {notices.map((n) => (
          <Card key={n.id} onPress={() => {
              setOpen(open === n.id ? null : n.id);
              if (!n.wasRead) markNoticeRead(n.id);
            }} style={{ paddingVertical: 14, paddingHorizontal: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {n.wasRead ? null : <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: th.accent }} />}
              <Txt style={[s.title, { flex: 1 }]}>{n.subject}</Txt>
            </View>
            <Txt style={{ fontSize: 13, color: th.ink2, marginTop: 2, marginBottom: 7 }}>{[n.author, when(n.startDate)].filter(Boolean).join(' · ')}</Txt>
            <Txt numberOfLines={open === n.id ? undefined : 2} style={{ fontSize: 15, lineHeight: 21, fontWeight: '400' }}>{n.content}</Txt>
          </Card>
        ))}
      </View>
    </Body>
  );
}

export function SettingsScreen() {
  const th = useTheme();
  const { snapshot, username, signOut, notifications } = useApp();
  const row = (label: string, value: string, first = false) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52, borderTopWidth: first ? 0 : 1, borderTopColor: th.line }}>
      <Txt style={{ fontSize: 16, fontWeight: '600' }}>{label}</Txt>
      <Txt style={{ fontSize: 16, color: th.ink2 }}>{value}</Txt>
    </View>
  );
  const synced = snapshot ? `${when(iso(new Date(snapshot.fetchedAt)))}, ${clock(new Date(snapshot.fetchedAt))}` : t.never;
  const box = { marginHorizontal: 16, paddingHorizontal: 16 };
  return (
    <Body>
      <BackBar />
      <Head title={t.settings} />
      <Label>{t.appearance}</Label>
      <Card style={box}>
        {row(t.themeRow, t.themeSystem, true)}
        {row(t.language, t.polish)}
      </Card>
      <Label>{t.data}</Label>
      <Card style={box}>
        {row(t.lastSync, synced, true)}
        {notifications === null ? null : row(t.notifications, notifications ? t.notifOn : t.notifOff)}
      </Card>
      <Label>{t.account}</Label>
      <Card style={box}>
        {row(t.loginUser, username, true)}
        <Pressable
          onPress={() => Alert.alert(t.logout, t.logoutConfirm, [{ text: t.cancel, style: 'cancel' }, { text: t.ok, style: 'destructive', onPress: () => void signOut() }])}
          style={{ height: 52, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: th.line }}
        >
          <Txt style={{ fontSize: 16, fontWeight: '700', color: th.cat.t.fg }}>{t.logout}</Txt>
        </Pressable>
      </Card>
    </Body>
  );
}
