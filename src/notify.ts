// Notifications about new grades, messages, notices and tests. The check
// runs in an iOS background task: the system decides when (never more often
// than every 15 minutes, usually much less often, and not at all after the
// app is swiped away in the app switcher). It reads the same snapshot the
// app shows and never opens a message, so nothing gets marked as read.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { changes } from './changes';
import { t } from './i18n';
import { loadMessages, loadSnapshot, type Snapshot } from './librus/api';
import { setCredentials } from './librus/http';
import { lastBells } from './plan';

export const CREDENTIALS_KEY = 'librus.credentials';
export const SNAPSHOT_KEY = 'snapshot.v1';
const TASK = 'szkola-plus-check';
const MIN_INTERVAL_MINUTES = 15;
const HOME_KEY = 'homeAlert.v1';
const CHECK_KEY = 'bgcheck.v1';

// When iOS last ran the background check and whether the messages loaded:
// the only way to tell, on the phone, that the check runs at all.
export interface LastCheck {
  at: number;
  ok: boolean;
  messages: boolean;
}

export async function lastCheck(): Promise<LastCheck | null> {
  const saved = await AsyncStorage.getItem(CHECK_KEY).catch(() => null);
  return saved ? (JSON.parse(saved) as LastCheck) : null;
}

const note = (ok: boolean, messages: boolean) => AsyncStorage.setItem(CHECK_KEY, JSON.stringify({ at: Date.now(), ok, messages })).catch(() => undefined);
const native = Platform.OS === 'ios' && process.env.EXPO_PUBLIC_DEMO !== '1';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: n.request.identifier.startsWith('home:'), shouldSetBadge: false }),
  });

  TaskManager.defineTask(TASK, async () => {
    try {
      const [stored, cached] = await Promise.all([SecureStore.getItemAsync(CREDENTIALS_KEY), AsyncStorage.getItem(SNAPSHOT_KEY)]);
      if (!stored || !cached) return BackgroundTask.BackgroundTaskResult.Success;
      const who = JSON.parse(stored) as { username: string; password: string };
      setCredentials(who);
      const prev = JSON.parse(cached) as Snapshot;
      let next = await loadSnapshot();
      const loaded = next.messages.available;
      // Messages often fail on the first try. Ask once more; if they still do
      // not come, keep the ones known, so a new one is still new next time
      // instead of the list being wiped.
      if (!loaded) next = { ...next, messages: await loadMessages().catch(() => prev.messages) };
      // The plan may have changed since the app was last open.
      await planHome(next, who.username);
      const titles = { grade: t.notifGrade, message: t.notifMessage, notice: t.notifNotice, event: t.notifEvent };
      for (const change of changes(prev, next, titles)) {
        await Notifications.scheduleNotificationAsync({ content: { title: change.title, body: change.body, sound: true }, trigger: null });
      }
      await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
      await Notifications.setBadgeCountAsync(next.messages.unread);
      await note(true, loaded || next.messages.available);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      await note(false, false);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

// Asks for permission once and registers the background check. Returns
// whether notifications are allowed; null where they do not exist (preview).
export async function enableNotifications(): Promise<boolean | null> {
  if (!native) return null;
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
    }
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: MIN_INTERVAL_MINUTES });
    return permission.granted;
  } catch {
    return false;
  }
}

export async function disableNotifications(): Promise<void> {
  if (!native) return;
  try {
    await clearHome('home:');
    await BackgroundTask.unregisterTaskAsync(TASK);
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // Nothing was registered.
  }
}

// "Lessons end in 15 minutes": the phone itself shows these at the set
// time, so they come even when the app is closed. They are laid out anew
// from every fresh plan, for as many days as the plan covers (three weeks).
// ponytail: a plan changed while the app stays closed reaches them only
// through the background check, which iOS runs when it pleases.
// Minutes before the last bell; 0 is off. Fifteen until chosen otherwise.
export async function homeAlertAhead(): Promise<number> {
  const saved = await AsyncStorage.getItem(HOME_KEY);
  return saved === '0' ? 0 : saved === '30' ? 30 : 15;
}

async function clearHome(prefix: string): Promise<void> {
  if (!native) return;
  const planned = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(planned.filter((n) => n.identifier.startsWith(prefix)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

export async function planHome(snapshot: Snapshot, username: string): Promise<void> {
  if (!native || !username) return;
  try {
    await clearHome(`home:${username}:`);
    const ahead = await homeAlertAhead();
    if (!ahead) return;
    for (const bell of lastBells(snapshot.timetable)) {
      const [y, m, d] = bell.date.split('-').map(Number);
      const [h, min] = bell.to.split(':').map(Number);
      const at = new Date(y, m - 1, d, h, min - ahead);
      if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `home:${username}:${bell.date}`,
        content: { title: `${snapshot.student.firstName} ${t.homeSoonBody}`, body: `${t.homeSoon} ${ahead} ${t.min}`, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
  } catch {
    // No permission, or nothing to plan from.
  }
}

// Removes one child's reminders: the child was taken off this phone.
export async function forgetHome(username: string): Promise<void> {
  await clearHome(`home:${username}:`).catch(() => undefined);
}

export async function setHomeAlert(ahead: number, snapshot: Snapshot | null, username: string): Promise<void> {
  await AsyncStorage.setItem(HOME_KEY, String(ahead));
  if (!ahead) await clearHome('home:').catch(() => undefined);
  else if (snapshot) await planHome(snapshot, username);
}

export function setBadge(count: number): void {
  if (native) void Notifications.setBadgeCountAsync(count).catch(() => false);
}
