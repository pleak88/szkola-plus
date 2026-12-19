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
import { CREDENTIALS_KEY, SNAPSHOT_KEY, disableNotifications, enableNotifications, setBadge } from './notify';

const SEEN_KEY = 'seenGrades.v1';
const REFRESH_AFTER_MS = 5 * 60 * 1000;

export type Route =
  | { name: 'plan' }
  | { name: 'tasks' }
  | { name: 'tests' }
  | { name: 'changes' }
  | { name: 'attendance' }
  | { name: 'notices' }
  | { name: 'settings' }
  | { name: 'message'; mailbox: Mailbox; item: MessageItem }
  | { name: 'compose'; reply?: FullMessage };

interface AppValue {
  phase: 'boot' | 'login' | 'ready';
  username: string;
  snapshot: Snapshot | null;
  loading: boolean;
  problem: ErrorKind | null;
  problemDetail: string;
  seenGrades: Set<number>;
  // null: not known yet, or no notifications on this platform.
  notifications: boolean | null;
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
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<ErrorKind | null>(null);
  const [problemDetail, setProblemDetail] = useState('');
  const [seenGrades, setSeenGrades] = useState<Set<number>>(new Set());
  const [notifications, setNotifications] = useState<boolean | null>(null);
  const [tab, setTabState] = useState(0);
  const [stack, setStack] = useState<Route[]>([]);
  const busy = useRef(false);
  const snapshotRef = useRef<Snapshot | null>(null);
  snapshotRef.current = snapshot;

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const fresh = await backend.loadSnapshot();
      setSnapshot(fresh);
      setMessageTries(0);
      setProblem(null);
      setBadge(fresh.messages.unread);
      // The very first load: everything already there counts as seen.
      setSeenGrades((seen) => {
        if (snapshotRef.current !== null || seen.size) return seen;
        const all = new Set(fresh.grades.map((g) => g.id));
        if (!DEMO) void AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
        return all;
      });
      if (!DEMO) void AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(fresh));
    } catch (err) {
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
        setPhase('ready');
        await refresh();
        return;
      }
      const stored = await SecureStore.getItemAsync(CREDENTIALS_KEY).catch(() => null);
      if (!stored) {
        setPhase('login');
        return;
      }
      const creds = JSON.parse(stored) as { username: string; password: string };
      backend.setCredentials(creds);
      setUsername(creds.username);
      const [cached, seen] = await Promise.all([AsyncStorage.getItem(SNAPSHOT_KEY), AsyncStorage.getItem(SEEN_KEY)]);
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
    if (phase === 'ready') void enableNotifications().then(setNotifications);
  }, [phase]);

  // Coming back to the app after a while: load fresh data.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const at = snapshotRef.current?.fetchedAt ?? 0;
      if (state === 'active' && phase === 'ready' && Date.now() - at > REFRESH_AFTER_MS) void refresh();
    });
    return () => sub.remove();
  }, [phase, refresh]);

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
      snapshot,
      loading,
      problem,
      problemDetail,
      seenGrades,
      notifications,
      tab,
      stack,
      refresh,
      signIn: async (user, password) => {
        try {
          await backend.login(user, password);
        } catch (err) {
          return { kind: kindOf(err), detail: err instanceof Error ? err.message : '' };
        }
        backend.setCredentials({ username: user, password });
        await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify({ username: user, password }), {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        });
        setUsername(user);
        setProblem(null);
        setPhase('ready');
        void refresh();
        return null;
      },
      signOut: async () => {
        await disableNotifications();
        await backend.logout();
        await SecureStore.deleteItemAsync(CREDENTIALS_KEY).catch(() => undefined);
        await AsyncStorage.multiRemove([SNAPSHOT_KEY, SEEN_KEY]);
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
        const all = new Set((snapshotRef.current?.grades ?? []).map((g) => g.id));
        setSeenGrades(all);
        if (!DEMO) void AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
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
    [phase, username, snapshot, loading, problem, problemDetail, seenGrades, notifications, tab, stack, refresh, refreshMessages, messagesStopped, retryMessages],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
