// App state: who is logged in, the last snapshot of school data (cached on
// the phone so the app opens instantly and works offline), and navigation.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { backend, DEMO } from './backend';
import type { Mailbox, Snapshot } from './librus/api';
import { LibrusError, type ErrorKind } from './librus/http';
import type { FullMessage, MessageItem } from './librus/parse';
import { CREDENTIALS_KEY, SNAPSHOT_KEY, disableNotifications, enableNotifications, forgetHome, homeAlertAhead, planHome, setBadge, setHomeAlert as saveHomeAlert } from './notify';

const SEEN_KEY = 'seenGrades.v1';
// Every child is a Synergia login of its own. All of them are kept in the
// keychain; CREDENTIALS_KEY and SNAPSHOT_KEY always hold the chosen one, so
// the background check keeps working on it.
const ACCOUNTS_KEY = 'librus.accounts';
const KIDS_KEY = 'kids.v1';
const stash = (username: string) => `${SNAPSHOT_KEY}:${username}`;

type Creds = { username: string; password: string };
export interface Kid {
  username: string;
  name: string;
  // A small picture as a data URI, chosen in the settings.
  photo?: string;
}
const REFRESH_AFTER_MS = 5 * 60 * 1000;

export type Route =
  | { name: 'tasks' }
  | { name: 'attendance' }
  | { name: 'notices' }
  | { name: 'message'; mailbox: Mailbox; item: MessageItem }
  | { name: 'compose'; reply?: FullMessage };

interface AppValue {
  phase: 'boot' | 'login' | 'ready';
  username: string;
  kids: Kid[];
  // The login screen is open to add one more child.
  adding: boolean;
  setAdding: (on: boolean) => void;
  switchKid: (username: string) => Promise<void>;
  setPhoto: (username: string, photo: string | undefined) => void;
  snapshot: Snapshot | null;
  loading: boolean;
  problem: ErrorKind | null;
  problemDetail: string;
  seenGrades: Set<number>;
  // null: not known yet, or no notifications on this platform.
  notifications: boolean | null;
  // Minutes before the last lesson ends at which the phone reminds; 0 is off.
  homeAlert: number;
  setHomeAlert: (ahead: number) => void;
  tab: number;
  stack: Route[];
  // null on success; `detail` is a technical line without any credentials.
  signIn: (username: string, password: string) => Promise<{ kind: ErrorKind; detail: string } | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  refreshMessages: () => Promise<void>;
  messagesStopped: boolean;
  retryMessages: () => void;
  markGradesSeen: () => void;
  markMessageRead: (id: string) => void;
  markNoticeRead: (id: string) => void;
  setTab: (tab: number) => void;
  push: (route: Route) => void;
  pop: () => void;
}

const Ctx = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const value = useContext(Ctx);
  if (!value) throw new Error('useApp outside AppProvider');
  return value;
}

function kindOf(err: unknown): ErrorKind {
  return err instanceof LibrusError ? err.kind : 'unexpected';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<AppValue['phase']>('boot');
  const [username, setUsername] = useState('');
  const [kids, setKids] = useState<Kid[]>([]);
  const [adding, setAdding] = useState(false);
  const accounts = useRef<Creds[]>([]);
  const usernameRef = useRef('');
  usernameRef.current = username;
  // Counts the switches between children: an answer that arrives for the
  // child shown before is dropped.
  const turn = useRef(0);
  // The first load of a child: everything already there counts as seen.
  const welcome = useRef(false);
  const saveKids = (next: Kid[]) => {
    setKids(next);
    if (!DEMO) void AsyncStorage.setItem(KIDS_KEY, JSON.stringify(next));
  };
  const kidsRef = useRef<Kid[]>([]);
  kidsRef.current = kids;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<ErrorKind | null>(null);
  const [problemDetail, setProblemDetail] = useState('');
  const [seenGrades, setSeenGrades] = useState<Set<number>>(new Set());
  const [notifications, setNotifications] = useState<boolean | null>(null);
  const [homeAlert, setHomeAlertState] = useState(15);
  useEffect(() => {
    void homeAlertAhead().then(setHomeAlertState);
  }, []);
  const [tab, setTabState] = useState(0);
  const [stack, setStack] = useState<Route[]>([]);
  const busy = useRef(false);
  const snapshotRef = useRef<Snapshot | null>(null);
  snapshotRef.current = snapshot;

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    const mine = turn.current;
    try {
      const fresh = await backend.loadSnapshot();
      if (mine !== turn.current) return;
      setSnapshot(fresh);
      const who = usernameRef.current;
      const known = kidsRef.current.find((k) => k.username === who);
      if (who && known?.name !== fresh.student.firstName) saveKids(known ? kidsRef.current.map((k) => (k === known ? { ...k, name: fresh.student.firstName } : k)) : [...kidsRef.current, { username: who, name: fresh.student.firstName }]);
      setMessageTries(0);
      setProblem(null);
      setBadge(fresh.messages.unread);
      void planHome(fresh, who);
      setSeenGrades((seen) => {
        if (!welcome.current) return seen;
        welcome.current = false;
        const all = new Set([...seen, ...fresh.grades.map((g) => g.id)]);
        if (!DEMO) void AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
        return all;
      });
      if (!DEMO) void AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(fresh));
    } catch (err) {
      if (mine !== turn.current) return;
      const kind = kindOf(err);
      setProblem(kind);
      setProblemDetail(String(err instanceof Error ? err.message : err).slice(0, 140));
      // A password Librus no longer accepts: back to the login screen.
      if (kind === 'credentials') setPhase('login');
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      if (DEMO) {
        setUsername('demo');
        usernameRef.current = 'demo';
        accounts.current = [{ username: 'demo', password: '' }];
        setPhase('ready');
        await refresh();
        return;
      }
      const stored = await SecureStore.getItemAsync(CREDENTIALS_KEY).catch(() => null);
      if (!stored) {
        setPhase('login');
        return;
      }
      const creds = JSON.parse(stored) as Creds;
      backend.setCredentials(creds);
      setUsername(creds.username);
      usernameRef.current = creds.username;
      const [cached, seen, all, known] = await Promise.all([AsyncStorage.getItem(SNAPSHOT_KEY), AsyncStorage.getItem(SEEN_KEY), SecureStore.getItemAsync(ACCOUNTS_KEY).catch(() => null), AsyncStorage.getItem(KIDS_KEY)]);
      accounts.current = all ? (JSON.parse(all) as Creds[]) : [creds];
      if (known) {
        kidsRef.current = JSON.parse(known) as Kid[];
        setKids(kidsRef.current);
      }
      welcome.current = !cached && !seen;
      if (seen) setSeenGrades(new Set(JSON.parse(seen) as number[]));
      if (cached) {
        snapshotRef.current = JSON.parse(cached) as Snapshot;
        setSnapshot(snapshotRef.current);
      }
      setPhase('ready');
      await refresh();
    })();
  }, [refresh]);

  useEffect(() => {
    // Permission may have just been given: lay the reminders out again.
    if (phase === 'ready') void enableNotifications().then((allowed) => {
      setNotifications(allowed);
      if (allowed && snapshotRef.current) void planHome(snapshotRef.current, usernameRef.current);
    });
  }, [phase]);

  // Coming back to the app after a while: load fresh data.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const at = snapshotRef.current?.fetchedAt ?? 0;
      if (state === 'active' && phase === 'ready' && Date.now() - at > REFRESH_AFTER_MS) void refresh();
    });
    return () => sub.remove();
  }, [phase, refresh]);

  const saveAccounts = (next: Creds[]) => {
    accounts.current = next;
    if (DEMO) return Promise.resolve();
    return SecureStore.setItemAsync(ACCOUNTS_KEY, JSON.stringify(next), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  };
  // Puts the shown child's data aside before another child takes the screen.
  const leave = async () => {
    turn.current += 1;
    busy.current = false;
    setLoading(false);
    if (!DEMO && usernameRef.current && snapshotRef.current) await AsyncStorage.setItem(stash(usernameRef.current), JSON.stringify(snapshotRef.current));
    await backend.logout();
  };
  const show = async (creds: Creds) => {
    backend.setCredentials(creds);
    const cached = DEMO ? null : await AsyncStorage.getItem(stash(creds.username));
    if (!DEMO) {
      await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(creds), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
      if (cached) await AsyncStorage.setItem(SNAPSHOT_KEY, cached);
      else await AsyncStorage.removeItem(SNAPSHOT_KEY);
    }
    snapshotRef.current = cached ? (JSON.parse(cached) as Snapshot) : null;
    setSnapshot(snapshotRef.current);
    welcome.current = !cached;
    usernameRef.current = creds.username;
    setUsername(creds.username);
    setProblem(null);
    setStack([]);
    setTabState(0);
  };
  const switchKid = async (to: string) => {
    const creds = accounts.current.find((a) => a.username === to);
    if (!creds || to === usernameRef.current) return;
    await leave();
    await show(creds);
    void refresh();
  };

  const refreshMessages = useCallback(async () => {
    try {
      const messages = await backend.loadMessages();
      setSnapshot((s) => (s ? { ...s, messages } : s));
      setBadge(messages.unread);
    } catch (err) {
      setSnapshot((s) => (s ? { ...s, messages: backend.messagesIssue(err) } : s));
    }
  }, []);

  // Messages that did not load with the rest are asked again by themselves,
  // on any screen: after 5, 10, 20, 40 and 60 s, then no more until the user
  // asks. Never after "come back later" (HTTP 429/5xx) or a captcha: more
  // requests are exactly what Librus is refusing there.
  const [messageTries, setMessageTries] = useState(0);
  const issue = snapshot?.messages.issue?.kind;
  const waiting = phase === 'ready' && snapshot !== null && !snapshot.messages.available;
  const messagesStopped = waiting && (messageTries >= 5 || issue === 'maintenance' || issue === 'captcha');
  useEffect(() => {
    if (!waiting || messagesStopped || loading) return;
    const timer = setTimeout(() => void refreshMessages().finally(() => setMessageTries((n) => n + 1)), Math.min(60000, 5000 * 2 ** messageTries));
    return () => clearTimeout(timer);
  }, [waiting, messagesStopped, loading, messageTries, refreshMessages]);
  const retryMessages = useCallback(() => {
    setMessageTries(0);
    setSnapshot((s) => (s ? { ...s, messages: { available: false, unread: 0, inbox: [] } } : s));
    void refreshMessages();
  }, [refreshMessages]);

  const value = useMemo<AppValue>(
    () => ({
      phase,
      username,
      kids,
      adding,
      setAdding,
      switchKid,
      setPhoto: (who, photo) => saveKids(kidsRef.current.map((k) => (k.username === who ? { ...k, photo } : k))),
      snapshot,
      loading,
      problem,
      problemDetail,
      seenGrades,
      notifications,
      homeAlert,
      setHomeAlert: (ahead: number) => {
        setHomeAlertState(ahead);
        void saveHomeAlert(ahead, snapshotRef.current, usernameRef.current);
      },
      tab,
      stack,
      refresh,
      // The first child, or one more: the child shown until now is put aside
      // and, if Librus refuses the new login, comes back by itself with the
      // next request.
      signIn: async (user, password) => {
        const creds = { username: user, password };
        await leave();
        try {
          await backend.login(user, password);
        } catch (err) {
          return { kind: kindOf(err), detail: err instanceof Error ? err.message : '' };
        }
        await saveAccounts([...accounts.current.filter((a) => a.username !== user), creds]);
        await show(creds);
        setAdding(false);
        setPhase('ready');
        void refresh();
        return null;
      },
      // Removes the shown child from the phone; another one, if there is
      // one, takes the screen.
      signOut: async () => {
        const gone = usernameRef.current;
        turn.current += 1;
        const rest = accounts.current.filter((a) => a.username !== gone);
        await saveAccounts(rest);
        saveKids(kidsRef.current.filter((k) => k.username !== gone));
        await backend.logout();
        if (!DEMO) await AsyncStorage.removeItem(stash(gone));
        void forgetHome(gone);
        if (rest.length) {
          await show(rest[0]);
          void refresh();
          return;
        }
        await disableNotifications();
        await SecureStore.deleteItemAsync(CREDENTIALS_KEY).catch(() => undefined);
        await SecureStore.deleteItemAsync(ACCOUNTS_KEY).catch(() => undefined);
        await AsyncStorage.multiRemove([SNAPSHOT_KEY, SEEN_KEY, KIDS_KEY]);
        usernameRef.current = '';
        snapshotRef.current = null;
        setSnapshot(null);
        setSeenGrades(new Set());
        setStack([]);
        setTabState(0);
        setUsername('');
        setPhase('login');
      },
      refreshMessages,
      messagesStopped,
      retryMessages,
      markGradesSeen: () => {
        // Added to what is known, so the other children's grades stay seen.
        setSeenGrades((seen) => {
          const all = new Set([...seen, ...(snapshotRef.current?.grades ?? []).map((g) => g.id)]);
          if (!DEMO) void AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
          return all;
        });
      },
      markMessageRead: (id) => {
        setSnapshot((s) => {
          if (!s) return s;
          const item = s.messages.inbox.find((m) => m.id === id);
          if (!item || item.read) return s;
          return {
            ...s,
            messages: { ...s.messages, unread: Math.max(0, s.messages.unread - 1), inbox: s.messages.inbox.map((m) => (m.id === id ? { ...m, read: true } : m)) },
          };
        });
      },
      // Shown as read at once; Librus is told in the background, and the next
      // refresh brings the true state either way.
      markNoticeRead: (id) => {
        void backend.markNoticeRead(id).catch(() => undefined);
        setSnapshot((s) => (s ? { ...s, notices: s.notices.map((n) => (n.id === id ? { ...n, wasRead: true } : n)) } : s));
      },
      setTab: (next) => {
        setStack([]);
        setTabState(next);
      },
      push: (route) => setStack((s) => [...s, route]),
      pop: () => setStack((s) => s.slice(0, -1)),
    }),
    [phase, username, kids, adding, snapshot, loading, problem, problemDetail, seenGrades, notifications, homeAlert, tab, stack, refresh, refreshMessages, messagesStopped, retryMessages],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
