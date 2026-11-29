import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { t } from '../i18n';

const CHANNEL_ID = 'reminders';

export type ReminderResult =
  | { ok: true }
  | { ok: false; reason: 'permission' | 'unsupported'; message?: string };

// Регистрация обработчика не должна ронять приложение, если модуль недоступен.
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
} catch (err) {
  console.warn('Не удалось настроить обработчик уведомлений:', err);
}

/**
 * Создание канала может упасть в Expo Go (нативный модуль каналов отсутствует),
 * поэтому ошибку глушим и просто планируем без канала.
 */
async function ensureChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t('notifications.channelName'),
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#6366F1',
    });
    return true;
  } catch (err) {
    console.warn('Канал уведомлений недоступен (ожидаемо в Expo Go):', err);
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch (err) {
    console.warn('Не удалось запросить разрешение на уведомления:', err);
    return false;
  }
}

export async function scheduleDailyReminder(
  hour: number,
  minute: number,
): Promise<ReminderResult> {
  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  const hasChannel = await ensureChannel();

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: t('notifications.reminderTitle'),
        body: t('notifications.reminderBody'),
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(hasChannel ? { channelId: CHANNEL_ID } : {}),
      },
    });
    return { ok: true };
  } catch (err) {
    console.warn('Не удалось запланировать напоминание:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

export async function cancelReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (err) {
    console.warn('Не удалось отменить напоминания:', err);
  }
}
