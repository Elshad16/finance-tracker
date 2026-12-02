import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { t } from '../i18n';
import type { Subscription } from '../types';
import { reminderDates, daysBetween } from './subscriptions';
import { todayISO } from './date';

const CHANNEL_ID = 'reminders';

/** Стабильные идентификаторы: отмена только по ним, без cancelAll. */
export const DAILY_ID = 'reminder-daily';
export const DIGEST_PREFIX = 'digest-d';
export const DIGEST_DAYS = 7;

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

export type ReminderResult =
  | { ok: true; identifier?: string }
  | { ok: false; reason: 'permission' | 'unsupported'; message?: string };

/** Android 13+: сначала канал, потом разрешение — иначе системный запрос может не появиться. */
export async function ensureChannel(): Promise<boolean> {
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

async function cancelById(identifier: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    /* уведомления могло не быть */
  }
}

async function cancelByPrefix(prefix: string): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((item) => item.identifier.startsWith(prefix))
        .map((item) =>
          Notifications.cancelScheduledNotificationAsync(item.identifier).catch(
            () => undefined,
          ),
        ),
    );
  } catch (err) {
    console.warn('Не удалось отменить уведомления по префиксу:', err);
  }
}

/** Ежедневное напоминание «записать траты». */
export async function scheduleDailyReminder(
  hour: number,
  minute: number,
): Promise<ReminderResult> {
  const hasChannel = await ensureChannel();
  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  try {
    await cancelById(DAILY_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_ID,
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
    return { ok: true, identifier: DAILY_ID };
  } catch (err) {
    console.warn('Не удалось запланировать напоминание:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

/** Отменяет только ежедневное напоминание (не трогает сводки и долги). */
export async function cancelReminders(): Promise<void> {
  await cancelById(DAILY_ID);
}

/**
 * Ежедневная сводка: 7 уведомлений на ближайшие дни.
 * Первое — с актуальными цифрами за сегодня, остальные — нейтральный текст.
 */
export async function scheduleDigestReminders(input: {
  enabled: boolean;
  hour: number;
  minute: number;
  todayText: string;
  neutralText: string;
}): Promise<ReminderResult> {
  const hasChannel = await ensureChannel();
  await cancelByPrefix(DIGEST_PREFIX);
  if (!input.enabled) return { ok: true };

  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  try {
    const now = new Date();
    for (let day = 0; day < DIGEST_DAYS; day += 1) {
      const when = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + day,
        input.hour,
        input.minute,
        0,
        0,
      );
      if (when.getTime() <= now.getTime()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `${DIGEST_PREFIX}${day}`,
        content: {
          title: t('notifications.digestTitle'),
          body: day === 0 ? input.todayText : input.neutralText,
          sound: false,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          ...(hasChannel ? { channelId: CHANNEL_ID } : {}),
        },
      });
    }
    return { ok: true };
  } catch (err) {
    console.warn('Не удалось запланировать сводку:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

/** Напоминание о сроке долга (в 10:00 дня срока). */
export async function scheduleDebtReminder(input: {
  debtId: string;
  person: string;
  amount: string;
  dueDate: string;
}): Promise<ReminderResult> {
  const hasChannel = await ensureChannel();
  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  const [year, month, day] = input.dueDate.split('-').map(Number);
  const fireDate = new Date(year, month - 1, day, 10, 0, 0, 0);
  if (!Number.isFinite(fireDate.getTime()) || fireDate.getTime() <= Date.now()) {
    return { ok: false, reason: 'unsupported', message: 'due date is in the past' };
  }

  const identifier = `debt_${input.debtId}`;
  try {
    await cancelById(identifier);
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: t('notifications.debtReminderTitle'),
        body: t('notifications.debtReminderBody', {
          person: input.person,
          amount: input.amount,
        }),
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
        ...(hasChannel ? { channelId: CHANNEL_ID } : {}),
      },
    });
    return { ok: true, identifier };
  } catch (err) {
    console.warn('Не удалось запланировать напоминание о долге:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

export async function cancelDebtReminder(debtId: string): Promise<void> {
  await cancelById(`debt_${debtId}`);
}

/**
 * Напоминания по подписке за N дней до платежа (окно 60 дней).
 * Все уведомления подписки имеют префикс sub-<id>- и пересоздаются целиком.
 */
export async function scheduleSubscriptionReminders(
  subscription: Subscription,
  amountText: string,
  hour: number = 10,
  minute: number = 0,
  today: string = todayISO(),
): Promise<ReminderResult> {
  const hasChannel = await ensureChannel();
  await cancelByPrefix(`sub-${subscription.id}-`);
  if (!subscription.active) return { ok: true };

  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  const items = reminderDates(subscription, today, 60);
  try {
    for (const item of items) {
      const [y, m, d] = item.date.split('-').map(Number);
      const when = new Date(y, m - 1, d, hour, minute, 0, 0);
      if (when.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: {
          title: t('notifications.subscriptionTitle'),
          body: t('notifications.subscriptionBody', {
            days: item.daysBefore,
            name: subscription.name,
            amount: amountText,
          }),
          sound: false,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          ...(hasChannel ? { channelId: CHANNEL_ID } : {}),
        },
      });
    }
    return { ok: true };
  } catch (err) {
    console.warn('Не удалось запланировать напоминания подписки:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

export async function cancelSubscriptionReminders(subscriptionId: string): Promise<void> {
  await cancelByPrefix(`sub-${subscriptionId}-`);
}

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unknown';

export interface NotificationDiagnostics {
  permission: PermissionStatus;
  scheduled: number;
}

/** Диагностика для настроек: статус разрешения и число запланированных. */
export async function getNotificationDiagnostics(): Promise<NotificationDiagnostics> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return {
      permission: permission.granted
        ? 'granted'
        : permission.canAskAgain
          ? 'undetermined'
          : 'denied',
      scheduled: scheduled.length,
    };
  } catch {
    return { permission: 'unknown', scheduled: 0 };
  }
}

/** Тестовое уведомление через 5 секунд. */
export async function sendTestNotification(): Promise<ReminderResult> {
  const hasChannel = await ensureChannel();
  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };
  try {
    await cancelById('test-5s');
    await Notifications.scheduleNotificationAsync({
      identifier: 'test-5s',
      content: {
        title: t('notifications.testTitle'),
        body: t('notifications.testBody'),
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        ...(hasChannel ? { channelId: CHANNEL_ID } : {}),
      },
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

/** Открыть системные настройки приложения (разрешения, автозапуск). */
export async function openSystemSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch (err) {
    console.warn('Не удалось открыть настройки:', err);
  }
}

/** Сколько дней до плановой даты (для UI). */
export function daysUntil(dateISO: string, today: string = todayISO()): number {
  return Math.max(0, daysBetween(today, dateISO));
}
