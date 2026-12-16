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
import { loadSnapshot, type Snapshot } from './librus/api';
import { setCredentials } from './librus/http';

export const CREDENTIALS_KEY = 'librus.credentials';
export const SNAPSHOT_KEY = 'snapshot.v1';
const TASK = 'szkola-plus-check';
const MIN_INTERVAL_MINUTES = 15;
const native = Platform.OS === 'ios' && process.env.EXPO_PUBLIC_DEMO !== '1';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });

  TaskManager.defineTask(TASK, async () => {
    try {
      const [stored, cached] = await Promise.all([SecureStore.getItemAsync(CREDENTIALS_KEY), AsyncStorage.getItem(SNAPSHOT_KEY)]);
      if (!stored || !cached) return BackgroundTask.BackgroundTaskResult.Success;
      setCredentials(JSON.parse(stored) as { username: string; password: string });
      const next = await loadSnapshot();
      const titles = { grade: t.notifGrade, message: t.notifMessage, notice: t.notifNotice, event: t.notifEvent };
      for (const change of changes(JSON.parse(cached) as Snapshot, next, titles)) {
        await Notifications.scheduleNotificationAsync({ content: { title: change.title, body: change.body }, trigger: null });
      }
      await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
      await Notifications.setBadgeCountAsync(next.messages.unread);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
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
    await BackgroundTask.unregisterTaskAsync(TASK);
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // Nothing was registered.
  }
}

export function setBadge(count: number): void {
  if (native) void Notifications.setBadgeCountAsync(count).catch(() => false);
}
