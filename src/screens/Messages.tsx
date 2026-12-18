import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backend } from '../backend';
import { initials, when } from '../dates';
import { shareFile } from '../files';
import { t } from '../i18n';
import type { Mailbox } from '../librus/api';
import { LibrusError } from '../librus/http';
import { MESSAGE_MAX_TEXT, MESSAGE_MAX_TOPIC, replyTopic, type FullMessage, type MessageItem, type Recipient } from '../librus/parse';
import { KidsLoader } from '../Mascot';
import { useApp, type Route } from '../store';
import { FONT, useTheme, type Cat } from '../theme';
import { BackBar, Body, Btn, Card, Center, Head, Seg, StudentChip, Tile, Txt, s } from '../ui';

const BOXES: Mailbox[] = ['inbox', 'outbox', 'archive/inbox'];
const CATS: Cat[] = ['m', 'g', 'p', 'o', 'h', 't'];

function Avatar({ name }: { name: string }) {
  const th = useTheme();
  const cat = CATS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % CATS.length];
  return (
    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: th.cat[cat].bg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt style={{ color: th.cat[cat].fg, fontWeight: '800' }}>{initials(name)}</Txt>
    </View>
  );
}

export function Messages() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { snapshot, push, refresh, refreshMessages, loading } = useApp();
  // A refusal is asked again by itself a few times before it is believed.
  const [tries, setTries] = useState(0);
  const denied = snapshot !== null && !snapshot.messages.available;
  useEffect(() => {
    if (!denied || loading || tries >= 3) return;
    const timer = setTimeout(() => void refreshMessages().finally(() => setTries((n) => n + 1)), 5000);
    return () => clearTimeout(timer);
  }, [denied, loading, tries, refreshMessages]);
  const [box, setBox] = useState(0);
  const [other, setOther] = useState<{ box: number; list: MessageItem[] | null; failed: boolean }>({ box: 0, list: null, failed: false });

  const load = useCallback((index: number) => {
    setOther({ box: index, list: null, failed: false });
    backend.listMessages(BOXES[index]).then(
      (list) => setOther((o) => (o.box === index ? { box: index, list, failed: false } : o)),
      () => setOther((o) => (o.box === index ? { box: index, list: null, failed: true } : o)),
    );
  }, []);

  useEffect(() => {
    if (box !== 0) load(box);
  }, [box, load]);

  // A refresh is still asking Librus: not yet "no messages module".
  if (!snapshot || (denied && (loading || tries < 3))) {
    return (
      <Body refreshable={false}>
        <Head title={t.messages} right={<StudentChip />} />
        <KidsLoader title={t.loadingMessages} text={t.loadingWait} />
      </Body>
    );
  }

  if (!snapshot.messages.available) {
    return (
      <Body>
        <Head title={t.messages} right={<StudentChip />} />
        <Center cat="m" icon="lock-closed-outline" title={t.noModuleTitle} text={t.noModuleText}>
          <Btn ghost label={t.checkAgain} busy={loading} onPress={() => setTries(0)} />
        </Center>
      </Body>
    );
  }

  const list = box === 0 ? (snapshot?.messages.inbox ?? null) : other.box === box ? other.list : null;
  const unread = snapshot?.messages.unread ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <Body swipe={{ value: box, count: 3, onChange: setBox }}>
        <Head title={t.messages} right={<StudentChip />} />
        <Seg options={[unread ? `${t.inbox} · ${unread}` : t.inbox, t.outbox, t.archive]} value={box} onChange={setBox} />
        {box !== 0 && other.failed ? (
          <Center cat="t" icon="cloud-offline-outline" title={t.loadFailed} text={t.loadFailedText}>
            <Btn ghost label={t.retry} onPress={() => load(box)} />
          </Center>
        ) : list === null ? (
          <KidsLoader title={t.loadingMessages} text={t.loadingWait} />
        ) : list.length === 0 ? (
          <Center cat="m" icon="mail-outline" title={t.emptyBox} text={t.emptyBoxText} />
        ) : (
          <View style={s.list}>
            {list.map((m) => {
              const who = box === 1 ? m.receiver || m.sender : m.sender;
              const bold = box === 0 && !m.read;
              return (
                <Card key={m.id} onPress={() => push({ name: 'message', mailbox: BOXES[box], item: m })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, paddingHorizontal: 14, paddingVertical: 10 }}>
                  <Avatar name={who} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt numberOfLines={1} style={{ fontSize: 16, fontWeight: bold ? '700' : '500' }}>{who}</Txt>
                    <Txt numberOfLines={1} style={{ fontSize: 14, fontWeight: bold ? '700' : '500' }}>{m.topic}</Txt>
                    <Txt numberOfLines={1} style={{ fontSize: 13, color: th.ink2 }}>{m.preview}</Txt>
                  </View>
                  <View style={{ alignSelf: 'flex-start', alignItems: 'flex-end', gap: 7, paddingTop: 4 }}>
                    <Txt style={{ fontSize: 12, color: th.ink3, fontWeight: '600' }}>{when(m.sendDate)}</Txt>
                    {m.hasAttachment ? <Ionicons name="attach" size={16} color={th.ink3} /> : null}
                    {bold ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: th.accent }} /> : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </Body>
      <Pressable onPress={() => push({ name: 'compose' })} style={{ position: 'absolute', right: 20, bottom: Math.max(insets.bottom, 12) + 86 }}>
        <LinearGradient colors={th.hero} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="create-outline" size={26} color="#fff" />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

export function MessageView({ route }: { route: Extract<Route, { name: 'message' }> }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { push, pop, markMessageRead } = useApp();
  const [full, setFull] = useState<FullMessage | null>(null);
  const [file, setFile] = useState<{ id: string; failed: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const { mailbox, item } = route;

  const load = useCallback(() => {
    setFailed(false);
    backend.openMessage(mailbox, item.id).then(
      (message) => {
        if (!message) return setFailed(true);
        setFull(message);
        if (mailbox === 'inbox') markMessageRead(item.id);
      },
      () => setFailed(true),
    );
  }, [mailbox, item.id, markMessageRead]);

  useEffect(load, [load]);

  const download = async (attachment: { id: string; filename: string }) => {
    if (file && !file.failed) return;
    setFile({ id: attachment.id, failed: false });
    try {
      await shareFile(attachment.filename, await backend.downloadAttachment(attachment.id, item.id));
      setFile(null);
    } catch {
      setFile({ id: attachment.id, failed: true });
    }
  };

  const withdraw = () =>
    Alert.alert(t.withdraw, t.withdrawConfirm, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.withdraw,
        style: 'destructive',
        onPress: () => void backend.withdrawMessage(item.id).then(
          () => Alert.alert(t.withdrawnTitle, undefined, [{ text: t.ok, onPress: pop }]),
          () => Alert.alert(t.withdrawFailed, t.loadFailedText),
        ),
      },
    ]);

  const who = mailbox === 'outbox' ? item.receiver || (full?.receivers ?? []).join(', ') : item.sender;
  const canReply = mailbox !== 'outbox' && full !== null && full.senderId !== null && !full.noReply;

  return (
    <View style={{ flex: 1 }}>
      <Body refreshable={false}>
        <BackBar label={mailbox === 'inbox' ? t.inbox : mailbox === 'outbox' ? t.outbox : t.archive} />
        <Txt style={{ paddingHorizontal: 20, fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.5 }}>{item.topic}</Txt>
        <Card style={{ marginHorizontal: 16, marginTop: 14, paddingHorizontal: 14, height: 70, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={who} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt numberOfLines={1} style={s.title}>{mailbox === 'outbox' ? `${t.to}: ${who}` : who}</Txt>
            <Txt style={{ fontSize: 14, color: th.ink2 }}>{when(item.sendDate)}</Txt>
          </View>
        </Card>
        {failed ? (
          <Center cat="t" icon="cloud-offline-outline" title={t.loadFailed} text={t.loadFailedText}>
            <Btn ghost label={t.retry} onPress={load} />
          </Center>
        ) : full === null ? (
          <ActivityIndicator style={{ marginTop: 50 }} color={th.accent} />
        ) : (
          <>
            <Txt selectable style={{ paddingHorizontal: 20, paddingTop: 18, fontSize: 16, lineHeight: 24, fontWeight: '400' }}>{full.content}</Txt>
            {full.attachments.map((a) => (
              <Card key={a.id} onPress={() => void download(a)} style={{ marginHorizontal: 16, marginTop: 14, paddingHorizontal: 14, height: 62, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Tile cat="t" icon="attach" size={42} />
                <Txt numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>{a.filename}</Txt>
                {file?.id === a.id && !file.failed ? <ActivityIndicator color={th.accent} /> : <Ionicons name="download-outline" size={20} color={th.accent} />}
              </Card>
            ))}
            {file?.failed ? <Txt style={{ marginHorizontal: 20, marginTop: 10, fontSize: 13, color: th.cat.t.fg }}>{t.attachmentFailed}</Txt> : null}
            {full.withdrawn ? <Txt style={{ marginHorizontal: 20, marginTop: 18, fontSize: 13, color: th.ink3 }}>{t.withdrawnTitle}</Txt> : null}
            {mailbox === 'outbox' && full.canWithdraw && !full.withdrawn ? (
              <Pressable onPress={withdraw} hitSlop={8} style={{ marginHorizontal: 20, marginTop: 22 }}>
                <Txt style={{ color: th.cat.t.fg, fontWeight: '700' }}>{t.withdraw}</Txt>
              </Pressable>
            ) : null}
            {mailbox !== 'outbox' && !canReply ? <Txt style={{ marginHorizontal: 20, marginTop: 18, fontSize: 13, color: th.ink3 }}>{t.noReply}</Txt> : null}
          </>
        )}
      </Body>
      {canReply && full ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 12) + 6 }}>
          <Btn icon="arrow-undo-outline" label={t.reply} onPress={() => push({ name: 'compose', reply: full })} />
        </View>
      ) : null}
    </View>
  );
}

export function Compose({ route }: { route: Extract<Route, { name: 'compose' }> }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { pop, setTab } = useApp();
  const reply = route.reply;
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [group, setGroup] = useState(0);
  const [people, setPeople] = useState<Recipient[] | null>(null);
  const [to, setTo] = useState<Recipient | null>(reply && reply.senderId ? { accountId: reply.senderId, name: reply.sender, group: '', groupName: '' } : null);
  const [topic, setTopic] = useState(reply ? replyTopic(reply.topic) : '');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (reply) return;
    backend.loadRecipientGroups().then(setGroups, () => setFailed(true));
  }, [reply]);

  useEffect(() => {
    const current = groups[group];
    if (reply || !current) return;
    setPeople(null);
    backend.loadRecipients(current).then(
      (list) => setPeople(list.sort((a, b) => a.name.localeCompare(b.name, 'pl'))),
      (err) => (err instanceof LibrusError ? setPeople([]) : setFailed(true)),
    );
  }, [groups, group, reply]);

  const ready = to !== null && topic.trim().length > 0 && text.trim().length > 0;

  // One request, never repeated automatically: a second send could deliver
  // the same message twice.
  const send = async () => {
    if (!to || !ready) return;
    setBusy(true);
    const sent = await backend.sendMessage([to.accountId], topic, text, reply?.id);
    setBusy(false);
    if (sent === true) {
      Alert.alert(t.sentTitle, undefined, [{ text: t.ok, onPress: pop }]);
    } else if (sent === false) {
      Alert.alert(t.notSentTitle, t.notSentText);
    } else {
      Alert.alert(t.unsureTitle, t.unsureText, [{ text: t.close, style: 'cancel' }, { text: t.openOutbox, onPress: () => setTab(2) }]);
    }
  };

  const input = { fontFamily: FONT, fontSize: 16, color: th.ink, padding: 0 };
  const field = { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: th.line, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 };

  return (
    <KeyboardAvoidingView style={{ flex: 1, paddingTop: insets.top + 6 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flex: 1, backgroundColor: th.solid, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 14, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
          <Pressable onPress={pop} hitSlop={10}>
            <Txt style={{ color: th.accent, fontSize: 16, fontWeight: '700' }}>{t.cancel}</Txt>
          </Pressable>
          <Txt style={{ fontSize: 16, fontWeight: '700' }}>{reply ? t.reply : t.newMessage}</Txt>
          <Pressable onPress={() => void send()} disabled={!ready || busy} style={{ opacity: ready && !busy ? 1 : 0.45 }}>
            <LinearGradient colors={th.hero} style={{ height: 38, paddingHorizontal: 16, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={15} color="#fff" />}
              <Txt style={{ color: '#fff', fontWeight: '700' }}>{t.send}</Txt>
            </LinearGradient>
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <View style={field}>
            <Txt style={{ width: 52, color: th.ink2, fontSize: 14 }}>{t.to}</Txt>
            {to ? (
              <Pressable onPress={() => (reply ? undefined : setTo(null))} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingLeft: 12, paddingRight: 10, borderRadius: 17, backgroundColor: th.cat.m.bg }}>
                <Txt style={{ color: th.cat.m.fg, fontSize: 14, fontWeight: '700' }}>{to.name}</Txt>
                {reply ? null : <Ionicons name="close" size={15} color={th.cat.m.fg} />}
              </Pressable>
            ) : (
              <Txt style={{ color: th.ink3, fontSize: 16 }}>{t.chooseRecipient}</Txt>
            )}
          </View>

          {!to && !reply ? (
            <View style={{ borderBottomWidth: 1, borderBottomColor: th.line, paddingBottom: 8 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 12 }}>
                {groups.map((g, index) => (
                  <Pressable key={g.id} onPress={() => setGroup(index)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: index === group ? th.ink : th.track }}>
                    <Txt style={{ fontSize: 13, fontWeight: '700', color: index === group ? th.solid : th.ink2 }}>{g.name || g.id}</Txt>
                  </Pressable>
                ))}
              </ScrollView>
              {failed ? (
                <Txt style={{ color: th.cat.t.fg, paddingVertical: 10 }}>{t.loadFailedText}</Txt>
              ) : people === null ? (
                <ActivityIndicator style={{ marginVertical: 14 }} color={th.accent} />
              ) : people.length === 0 ? (
                <Txt style={{ color: th.ink2, paddingVertical: 10 }}>{t.noRecipients}</Txt>
              ) : (
                people.map((person) => (
                  <Pressable key={person.accountId} onPress={() => setTo(person)} style={{ height: 44, justifyContent: 'center' }}>
                    <Txt style={{ fontSize: 16, fontWeight: '600' }}>{person.name}</Txt>
                  </Pressable>
                ))
              )}
            </View>
          ) : null}

          <View style={field}>
            <Txt style={{ width: 52, color: th.ink2, fontSize: 14 }}>{t.topic}</Txt>
            <TextInput value={topic} onChangeText={setTopic} maxLength={MESSAGE_MAX_TOPIC} style={[input, { flex: 1 }]} />
          </View>
          <TextInput
            value={text} onChangeText={setText} multiline maxLength={MESSAGE_MAX_TEXT} placeholder={t.body} placeholderTextColor={th.ink3}
            style={[input, { minHeight: 220, paddingTop: 16, lineHeight: 23, textAlignVertical: 'top' }]}
          />
          <Txt style={{ fontSize: 13, color: th.ink3, textAlign: 'center', marginTop: 16 }}>{t.attachHint}</Txt>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
