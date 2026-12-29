import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import { Alert, LayoutAnimation, Pressable, View } from 'react-native';

import { clock, parseDate, shortDate, when } from '../dates';
import { t } from '../i18n';
import { iso } from '../librus/api';
import { lastCheck, type LastCheck } from '../notify';
import { useApp } from '../store';
import { Avatar } from './Messages';
import { useTheme } from '../theme';
import { BackBar, Body, Card, Chevron, KidPhoto, Label, Pill, Row, Seg, Sheet, Tag, Txt, s } from '../ui';

// A square, small picture: it is kept with the app's own data.
// ponytail: stored as a data URI in AsyncStorage; a file on disk if pictures ever get large.
async function pickPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 0.2, base64: true });
  const asset = res.canceled ? null : res.assets[0];
  return asset?.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : null;
}

export function More() {
  const th = useTheme();
  const { snapshot, kids, username, switchKid, setPhoto, setAdding } = useApp();
  const student = snapshot?.student;
  const change = (who: string) => void pickPhoto().then((photo) => photo && setPhoto(who, photo));
  return (
    <Body>
      <Card style={{ marginHorizontal: 16, marginTop: 14, paddingHorizontal: 14 }}>
        {kids.map((kid, index) => {
          const on = kid.username === username;
          return (
            <Pressable key={kid.username} onPress={() => void switchKid(kid.username)} style={{ height: 72, flexDirection: 'row', alignItems: 'center', gap: 13, borderTopWidth: index ? 1 : 0, borderTopColor: th.line }}>
              <Pressable
                hitSlop={8} accessibilityLabel={t.changePhoto}
                onPress={() => (kid.photo ? Alert.alert(kid.name, undefined, [{ text: t.changePhoto, onPress: () => change(kid.username) }, { text: t.removePhoto, style: 'destructive', onPress: () => setPhoto(kid.username, undefined) }, { text: t.cancel, style: 'cancel' }]) : change(kid.username))}
              >
                <KidPhoto kid={kid} size={50} />
                <View style={{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, backgroundColor: th.solid, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="camera-outline" size={13} color={th.ink2} />
                </View>
              </Pressable>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1} style={s.title}>{on && student ? `${student.firstName} ${student.lastName}`.trim() : kid.name}</Txt>
                <Txt numberOfLines={1} style={{ fontSize: 14, color: th.ink2 }}>{on && student?.className ? `${t.klass} ${student.className}` : kid.username}</Txt>
              </View>
              {on && kids.length > 1 ? <Ionicons name="checkmark-circle" size={22} color={th.accent} /> : null}
            </Pressable>
          );
        })}
        <Pressable onPress={() => setAdding(true)} style={{ height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: kids.length ? 1 : 0, borderTopColor: th.line }}>
          <Ionicons name="add-circle-outline" size={22} color={th.accent} />
          <Txt style={{ fontSize: 16, fontWeight: '700', color: th.accent }}>{t.addChild}</Txt>
        </Pressable>
      </Card>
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
    <Card style={{ flex: 1, height: 92, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18 }}>
      <Txt style={{ fontSize: 34, lineHeight: 36, fontWeight: '800', letterSpacing: -1 }}>{n}</Txt>
      <View style={{ flex: 1 }} />
      <Txt numberOfLines={1} style={{ fontSize: 13, color: th.ink2, fontWeight: '600' }}>{label}</Txt>
    </Card>
  );
  return (
    <Body>
      <BackBar />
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
      <View style={s.list}>
        {notices.length === 0 ? <Txt style={{ color: th.ink2, margin: 6 }}>{t.noNotices}</Txt> : null}
        {notices.map((n) => (
          <Card key={n.id} onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
              setOpen(open === n.id ? null : n.id);
              if (!n.wasRead) markNoticeRead(n.id);
            }} style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar bell name={n.author || n.subject} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={2} style={{ fontSize: 16, fontWeight: n.wasRead ? '600' : '800' }}>{n.subject}</Txt>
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
  const { username, signOut, notifications, homeAlert, setHomeAlert } = useApp();
  const row = (label: string, value: string, first = false) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52, borderTopWidth: first ? 0 : 1, borderTopColor: th.line }}>
      <Txt style={{ fontSize: 16, fontWeight: '600' }}>{label}</Txt>
      <Txt style={{ fontSize: 16, color: th.ink2 }}>{value}</Txt>
    </View>
  );
  const [choosing, setChoosing] = useState(false);
  const [check, setCheck] = useState<LastCheck | null>(null);
  useEffect(() => {
    void lastCheck().then(setCheck);
  }, []);
  const checked = check
    ? `${t.bgCheck}: ${when(iso(new Date(check.at)))}, ${clock(new Date(check.at))}${check.ok ? (check.messages ? '' : ` · ${t.bgCheckNoMessages}`) : ` · ${t.bgCheckFailed}`}`
    : t.bgCheckNever;
  const box = { marginHorizontal: 16, paddingHorizontal: 16 };
  return (
    <>
      <Label>{t.appearance}</Label>
      <Card style={box}>
        {row(t.themeRow, t.themeSystem, true)}
        {row(t.language, t.polish)}
      </Card>
      <Label>{t.notifications}</Label>
      <Card onPress={() => setChoosing(true)} style={[box, { height: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
        <Txt numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{t.homeAlert}</Txt>
        <Txt style={{ fontSize: 16, color: th.ink2 }}>{homeAlert ? `${homeAlert} ${t.min}` : t.homeAlertOffShort}</Txt>
        <Chevron />
      </Card>
      {notifications === null ? null : <Txt style={{ marginHorizontal: 20, marginTop: 8, fontSize: 13, lineHeight: 18, color: th.ink3 }}>{checked}</Txt>}
      <Sheet visible={choosing} onClose={() => setChoosing(false)}>
        <View style={{ paddingHorizontal: 22 }}>
        <Txt style={{ fontSize: 20, fontWeight: '700', marginBottom: 6 }}>{t.homeAlert}</Txt>
        {[0, 15, 30].map((ahead, index) => (
          <Pressable
            key={ahead} accessibilityRole="radio" accessibilityState={{ selected: homeAlert === ahead }}
            onPress={() => {
              setHomeAlert(ahead);
              setChoosing(false);
            }}
            style={{ height: 52, flexDirection: 'row', alignItems: 'center', borderTopWidth: index ? 1 : 0, borderTopColor: th.line }}
          >
            <Txt style={{ flex: 1, fontSize: 16, fontWeight: homeAlert === ahead ? '700' : '500' }}>{ahead ? `${ahead} ${t.homeAlertAhead}` : t.homeAlertOff}</Txt>
            {homeAlert === ahead ? <Ionicons name="checkmark" size={22} color={th.accent} /> : null}
          </Pressable>
        ))}
        {notifications === false ? <Txt style={{ marginTop: 10, fontSize: 13, lineHeight: 18, color: th.ink3 }}>{t.notifOff}</Txt> : null}
        </View>
      </Sheet>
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
