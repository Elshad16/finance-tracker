import { themedStyles } from '../theme';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Icon } from '../components/Icon';
import { useT } from '../i18n';
import { TimePickerModal } from '../components/TimePickerModal';
import { Card, Divider, SectionTitle, Segmented } from '../components/ui';
import {
  ACCENT_PRESETS,
  isValidHex,
  normalizeHex,
  readableTextColor,
} from '../lib/accent';
import { exportBackup, pickBackupFile } from '../lib/backup';
import { cancelReminders, scheduleDailyReminder } from '../lib/notifications';
import { baseCurrencyOf } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeMode } from '../theme/palettes';
import { colors, radius, spacing } from '../theme';

const LANGUAGE_OPTIONS = [
  { value: 'system' as const, labelKey: 'settings.languageSystem' },
  { value: 'ru' as const, labelKey: 'settings.languageRu' },
  { value: 'kk' as const, labelKey: 'settings.languageKk' },
  { value: 'en' as const, labelKey: 'settings.languageEn' },
];

function Row({
  icon,
  label,
  value,
  onPress,
  danger,
  right,
}: {
  icon: string;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: React.ReactNode;
}) {
  const content = (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Text style={styles.rowIconText}>{icon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.rowLabel, danger && { color: colors.expense }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
      </View>
      {value ? (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right ?? (onPress ? <Text style={styles.chevron}>›</Text> : null)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}>
      {content}
    </Pressable>
  );
}

export function SettingsScreen({
  onOpenCategories,
  onOpenCurrencies,
  onOpenBudgets,
  onOpenRecurring,
}: {
  onOpenCategories: () => void;
  onOpenCurrencies: () => void;
  onOpenBudgets: () => void;
  onOpenRecurring: () => void;
}) {
  const { data, updateSettings, importData, resetData } = useApp();
  const { mode, setMode, accent } = useTheme();
  const { t } = useT();
  const [showTime, setShowTime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hexInput, setHexInput] = useState(data.settings.accentColor ?? '');
  const hexValid = hexInput.trim().length === 0 || isValidHex(hexInput);

  const applyCustomAccent = () => {
    const normalized = normalizeHex(hexInput);
    if (!normalized) {
      Alert.alert('Неверный цвет', 'Введите HEX-цвет, например #4F46E5.');
      return;
    }
    updateSettings({ accentColor: normalized });
    setHexInput(normalized);
  };
  const base = baseCurrencyOf(data.settings);
  const { reminder } = data.settings;

  const toggleReminder = async (enabled: boolean) => {
    if (!enabled) {
      await cancelReminders();
      updateSettings({ reminder: { ...reminder, enabled: false } });
      return;
    }
    try {
      const result = await scheduleDailyReminder(reminder.hour, reminder.minute);
      if (result.ok) {
        updateSettings({ reminder: { ...reminder, enabled: true } });
        return;
      }
      if (result.reason === 'permission') {
        Alert.alert(
          'Нет разрешения',
          'Разрешите уведомления для приложения в настройках Android, чтобы получать напоминания.',
        );
        return;
      }
      // Expo Go на Android не умеет системные уведомления — включаем
      // напоминание внутри приложения, чтобы функция не выглядела сломанной.
      updateSettings({ reminder: { ...reminder, enabled: true } });
      Alert.alert(
        'Системные уведомления недоступны',
        'Expo Go на Android не поддерживает каналы уведомлений. Напоминание включено: при открытии приложения покажем подсказку, если за день ещё нет расходов.\n\nВ установленной сборке приложения будут настоящие уведомления.',
      );
    } catch (err) {
      Alert.alert('Не удалось включить напоминание', String(err));
    }
  };

  const changeTime = async (hour: number, minute: number) => {
    updateSettings({ reminder: { ...reminder, hour, minute } });
    if (reminder.enabled) {
      await scheduleDailyReminder(hour, minute);
    }
  };

  const doExport = async () => {
    try {
      setBusy(true);
      await exportBackup(data);
    } catch (err) {
      Alert.alert('Не удалось экспортировать', String(err));
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    try {
      const imported = await pickBackupFile();
      Alert.alert(
        'Заменить данные?',
        `В файле ${imported.transactions.length} операций и ${imported.categories.length} категорий. Текущие данные будут заменены.`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Импортировать',
            onPress: () => {
              const result = importData(imported);
              const parts = [`Загружено операций: ${result.imported}.`];
              if (result.skipped > 0) {
                parts.push(`Пропущено некорректных записей: ${result.skipped}.`);
              }
              if (result.reassigned > 0) {
                parts.push(
                  `Перенесено в другую категорию: ${result.reassigned}.`,
                );
              }
              Alert.alert('Импорт завершён', parts.join('\n'));
            },
          },
        ],
      );
    } catch (err) {
      if (String(err).includes('CANCELED')) return;
      Alert.alert('Не удалось импортировать', String(err));
    }
  };

  const doReset = () => {
    Alert.alert(
      'Удалить все данные?',
      'Все операции будут удалены без возможности восстановления. Сначала сделайте резервную копию.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить всё', style: 'destructive', onPress: () => resetData() },
      ],
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('settings.title')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle>Деньги</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="₸"
            label="Базовая валюта"
            value={`${base.code} ${base.symbol}`}
            onPress={onOpenCurrencies}
          />
          <Divider />
          <Row
            icon="💱"
            label="Валюты и курсы"
            value={`${data.settings.currencies.length}`}
            onPress={onOpenCurrencies}
          />
          <Divider />
          <Row
            icon="🗂"
            label="Категории"
            value={`${data.categories.length}`}
            onPress={onOpenCategories}
          />
          <Divider />
          <Row
            icon="🎯"
            label="Бюджеты и лимиты"
            value={`${Object.keys(data.budgets).length}`}
            onPress={onOpenBudgets}
          />
          <Divider />
          <Row
            icon="🔁"
            label="Регулярные операции"
            value={`${data.recurring.length}`}
            onPress={onOpenRecurring}
          />
        </Card>

        <SectionTitle>Напоминания</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="🔔"
            label="Напоминать записывать траты"
            right={
              <Switch
                value={reminder.enabled}
                onValueChange={toggleReminder}
                trackColor={{ false: colors.surfaceHi, true: `${colors.primary}AA` }}
                thumbColor={reminder.enabled ? colors.primaryHi : colors.textMuted}
              />
            }
          />
          <Divider />
          <Row
            icon="🕗"
            label="Время напоминания"
            value={`${String(reminder.hour).padStart(2, '0')}:${String(
              reminder.minute,
            ).padStart(2, '0')}`}
            onPress={() => setShowTime(true)}
          />
        </Card>

        <SectionTitle>Оформление</SectionTitle>
        <Card style={styles.card}>
          <View style={styles.themeRow}>
            <Segmented
              value={mode}
              onChange={(key) => setMode(key as ThemeMode)}
              options={[
                { key: 'dark', label: 'Тёмная' },
                { key: 'light', label: 'Светлая' },
                { key: 'system', label: 'Как в системе' },
              ]}
            />
          </View>
        </Card>

        <SectionTitle>{t('settings.language')}</SectionTitle>
        <Card style={styles.card}>
          {LANGUAGE_OPTIONS.map((option, index) => {
            const selected = (data.settings.language ?? 'system') === option.value;
            return (
              <View key={option.value}>
                {index > 0 ? <Divider /> : null}
                <Pressable
                  onPress={() => updateSettings({ language: option.value })}
                  style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
                >
                  <View style={styles.row}>
                    <View style={styles.rowIcon}>
                      <Icon name="settings" size={15} color={colors.textDim} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowLabel} maxFontSizeMultiplier={1.2}>
                        {t(option.labelKey)}
                      </Text>
                    </View>
                    {selected ? (
                      <Icon name="check" size={17} color={colors.primaryHi} />
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </Card>

        <SectionTitle>Цвет интерфейса</SectionTitle>
        <Card style={styles.card}>
          <View style={styles.accentBlock}>
            <View style={styles.accentRow}>
              {ACCENT_PRESETS.map((hex) => {
                const selected =
                  (data.settings.accentColor ?? '').toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => updateSettings({ accentColor: hex })}
                    accessibilityRole="button"
                    accessibilityLabel={`Цвет ${hex}`}
                    style={[
                      styles.accentDot,
                      { backgroundColor: hex },
                      selected && styles.accentDotActive,
                    ]}
                  >
                    {selected ? (
                      <Icon name="check" size={15} color={readableTextColor(hex)} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.hexRow}>
              <TextInput
                value={hexInput}
                onChangeText={setHexInput}
                placeholder="#4F46E5"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                style={[styles.hexInput, !hexValid && styles.hexInputError]}
              />
              <Pressable
                onPress={applyCustomAccent}
                style={({ pressed }) => [styles.hexButton, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.hexButtonText}>Применить</Text>
              </Pressable>
            </View>
            {!hexValid ? (
              <Text style={styles.hexError}>Формат: #RGB или #RRGGBB</Text>
            ) : null}

            <View style={styles.accentFooter}>
              <Text style={styles.accentHint} numberOfLines={1}>
                {accent ? `Свой цвет: ${accent}` : 'По умолчанию'}
              </Text>
              <Pressable
                onPress={() => {
                  updateSettings({ accentColor: undefined });
                  setHexInput('');
                }}
                hitSlop={8}
              >
                <Text style={styles.accentReset}>Сбросить</Text>
              </Pressable>
            </View>
          </View>
        </Card>

        <SectionTitle>Данные</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="⬆️"
            label={busy ? 'Экспорт…' : 'Экспорт в файл'}
            onPress={busy ? undefined : doExport}
          />
          <Divider />
          <Row icon="⬇️" label="Импорт из файла" onPress={doImport} />
          <Divider />
          <Row icon="🗑" label="Удалить все данные" onPress={doReset} danger />
        </Card>

        <View style={styles.about}>
          <Text style={styles.aboutTitle}>Финансы · 1.0.0</Text>
          <Text style={styles.aboutText}>
            {data.transactions.length} операций · {data.categories.length} категорий ·{' '}
            {data.settings.currencies.length} валют
          </Text>
          <Text style={styles.aboutText}>
            Данные хранятся только на этом телефоне. Регулярно делайте экспорт, чтобы не
            потерять их при переустановке приложения.
          </Text>
        </View>

        <View style={{ height: spacing.huge }} />
      </ScrollView>

      <TimePickerModal
        visible={showTime}
        hour={reminder.hour}
        minute={reminder.minute}
        onClose={() => setShowTime(false)}
        onChange={changeTime}
      />
    </View>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  card: {
    paddingVertical: 0,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 14,
    minHeight: 54,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconText: { fontSize: 15 },
  rowLabel: { color: colors.text, fontSize: 15, fontWeight: '500' },
  rowValue: { color: colors.textMuted, fontSize: 13, maxWidth: 130 },
  chevron: { color: colors.textMuted, fontSize: 20, marginLeft: 4 },
  themeRow: { paddingVertical: 12 },
  accentBlock: { paddingVertical: 12 },
  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  accentDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  accentDotActive: { borderWidth: 2.5, borderColor: colors.text },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  hexInput: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  hexInputError: { borderColor: colors.danger },
  hexButton: {
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hexButtonText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
  hexError: { color: colors.danger, fontSize: 11, marginTop: 6 },
  accentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  accentHint: { color: colors.textMuted, fontSize: 11, flexShrink: 1 },
  accentReset: { color: colors.primaryHi, fontSize: 12, fontWeight: '700' },
  about: { marginTop: spacing.xl, paddingHorizontal: 4 },
  aboutTitle: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  aboutText: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18,
  },
}));
