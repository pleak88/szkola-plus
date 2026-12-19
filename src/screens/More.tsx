import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Alert, LayoutAnimation, Pressable, View } from 'react-native';

import { clock, parseDate, shortDate, when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { useApp } from '../store';
import { Avatar } from './Messages';
import { useTheme } from '../theme';
import { BackBar, Body, Card, Chevron, Head, Label, Pill, Row, Seg, Tag, Txt, s } from '../ui';

export function More() {
  const th = useTheme();
  const { snapshot } = useApp();
  const student = snapshot?.student;
  return (
    <Body>
      <Head title={t.settings} />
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
      <SettingsContent />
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
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setOpen(open === n.id ? null : n.id);
              if (!n.wasRead) markNoticeRead(n.id);
            }} style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={n.author || n.subject} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={open === n.id ? undefined : 1} style={{ fontSize: 16, fontWeight: n.wasRead ? '600' : '800' }}>{n.subject}</Txt>
                <Txt numberOfLines={1} style={{ fontSize: 13, color: th.ink2 }}>{[n.author, when(n.startDate)].filter(Boolean).join(' · ')}</Txt>
              </View>
              {n.wasRead ? null : <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: th.accent }} />}
              <View style={{ transform: [{ rotate: open === n.id ? '90deg' : '0deg' }] }}>
                <Chevron />
              </View>
            </View>
            {open === n.id ? <Txt style={{ fontSize: 15, lineHeight: 21, fontWeight: '400', marginTop: 12 }}>{n.content}</Txt> : null}
          </Card>
        ))}
      </View>
    </Body>
  );
}

function SettingsContent() {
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
    <>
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
    </>
  );
}

export function SettingsScreen() {
  return (
    <Body>
      <BackBar />
      <Head title={t.settings} />
      <SettingsContent />
    </Body>
  );
}
