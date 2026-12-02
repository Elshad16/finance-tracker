import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { t } from '../i18n';

const CHANNEL_ID = 'reminders';
/** Идентификатор ежедневного напоминания (чтобы не трогать напоминания о долгах). */
const DAILY_ID = 'daily-reminder';

export type ReminderResult =
  | { ok: true }
  | { ok: false; reason: 'permission' | 'unsupported'; message?: string };

export interface DebtReminderInput {
  debtId: string;
  person: string;
  /** Уже отформатированная сумма с валютой. */
  amount: string;
  /** Срок вида YYYY-MM-DD. */
  dueDate: string;
}

export type DebtReminderResult =
  | { ok: true; identifier: string }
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
    await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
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
    return { ok: true };
  } catch (err) {
    console.warn('Не удалось запланировать напоминание:', err);
    return { ok: false, reason: 'unsupported', message: String(err) };
  }
}

/** Отменяет только ежедневное напоминание, не трогая напоминания о долгах. */
export async function cancelReminders(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(DAILY_ID);
  } catch (err) {
    console.warn('Не удалось отменить напоминания:', err);
  }
}

/**
 * Планирует напоминание о сроке возврата долга (в 10:00 дня срока).
 * Если дата уже прошла — уведомление не создаётся.
 */
export async function scheduleDebtReminder(
  input: DebtReminderInput,
): Promise<DebtReminderResult> {
  const granted = await requestNotificationPermission();
  if (!granted) return { ok: false, reason: 'permission' };

  const [year, month, day] = input.dueDate.split('-').map(Number);
  const fireDate = new Date(year, month - 1, day, 10, 0, 0, 0);
  if (!Number.isFinite(fireDate.getTime()) || fireDate.getTime() <= Date.now()) {
    return { ok: false, reason: 'unsupported', message: 'due date is in the past' };
  }

  const identifier = `debt_${input.debtId}`;
  const hasChannel = await ensureChannel();

  try {
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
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
  try {
    await Notifications.cancelScheduledNotificationAsync(`debt_${debtId}`);
  } catch (err) {
    console.warn('Не удалось отменить напоминание о долге:', err);
  }
}
