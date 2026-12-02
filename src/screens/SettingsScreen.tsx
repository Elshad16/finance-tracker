import { themedStyles } from '../theme';
import React, { useEffect, useState } from 'react';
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

import { Icon, type IconName } from '../components/Icon';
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
import {
  getNotificationDiagnostics,
  openSystemSettings,
  requestNotificationPermission,
  sendTestNotification,
  type NotificationDiagnostics,
} from '../lib/notifications';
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
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: React.ReactNode;
}) {
  const content = (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={18} color={danger ? colors.expense : colors.textDim} />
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
      {right ??
        (onPress ? <Icon name="chevronRight" size={16} color={colors.textMuted} /> : null)}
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
  onOpenGoals,
  onOpenRecurring,
  onOpenAccounts,
  onOpenDebts,
  onOpenSubscriptions,
  onOpenWork,
}: {
  onOpenCategories: () => void;
  onOpenCurrencies: () => void;
  onOpenBudgets: () => void;
  onOpenGoals: () => void;
  onOpenRecurring: () => void;
  onOpenAccounts: () => void;
  onOpenDebts: () => void;
  onOpenSubscriptions: () => void;
  onOpenWork: () => void;
}) {
  const { data, updateSettings, importData, resetData } = useApp();
  const { mode, setMode, accent } = useTheme();
  const { t, p } = useT();
  const [showTime, setShowTime] = useState(false);
  const [showDigestTime, setShowDigestTime] = useState(false);
  const [diag, setDiag] = useState<NotificationDiagnostics | null>(null);
  const [busy, setBusy] = useState(false);
  const [hexInput, setHexInput] = useState(data.settings.accentColor ?? '');
  const hexValid = hexInput.trim().length === 0 || isValidHex(hexInput);

  const applyCustomAccent = () => {
    const normalized = normalizeHex(hexInput);
    if (!normalized) {
      Alert.alert(t('settings.invalidColorTitle'), t('settings.invalidColorText'));
      return;
    }
    updateSettings({ accentColor: normalized });
    setHexInput(normalized);
  };
  const base = baseCurrencyOf(data.settings);
  const { reminder } = data.settings;
  const digest = data.settings.digest ?? { enabled: false, hour: 21, minute: 0 };

  const refreshDiagnostics = async () => {
    setDiag(await getNotificationDiagnostics());
  };

  useEffect(() => {
    refreshDiagnostics();
  }, [reminder.enabled, digest.enabled]);

  const ensurePermission = async (): Promise<boolean> => {
    const granted = await requestNotificationPermission();
    if (!granted) {
      Alert.alert(t('settings.noPermissionTitle'), t('settings.noPermissionText'));
      await refreshDiagnostics();
      return false;
    }
    return true;
  };

  const toggleReminder = async (enabled: boolean) => {
    if (!enabled) {
      updateSettings({ reminder: { ...reminder, enabled: false } });
      await refreshDiagnostics();
      return;
    }
    if (!(await ensurePermission())) return;
    updateSettings({ reminder: { ...reminder, enabled: true } });
    await refreshDiagnostics();
  };

  const changeTime = (hour: number, minute: number) => {
    updateSettings({ reminder: { ...reminder, hour, minute } });
  };

  const toggleDigest = async (enabled: boolean) => {
    if (!enabled) {
      updateSettings({ digest: { ...digest, enabled: false } });
      await refreshDiagnostics();
      return;
    }
    if (!(await ensurePermission())) return;
    updateSettings({ digest: { ...digest, enabled: true } });
    await refreshDiagnostics();
  };

  const changeDigestTime = (hour: number, minute: number) => {
    updateSettings({ digest: { ...digest, hour, minute } });
  };

  const testNotification = async () => {
    const result = await sendTestNotification();
    if (!result.ok) {
      Alert.alert(t('settings.noPermissionTitle'), t('settings.noPermissionText'));
      await refreshDiagnostics();
      return;
    }
    Alert.alert(t('settings.notifTestSentTitle'), t('settings.notifTestSentText'));
  };

  const doExport = async () => {
    try {
      setBusy(true);
      await exportBackup(data);
    } catch (err) {
      Alert.alert(t('settings.exportFailed'), String(err));
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    try {
      const imported = await pickBackupFile();
      Alert.alert(
        t('settings.replaceTitle'),
        t('settings.replaceText', {
          txs: `${imported.transactions.length} ${p('plural.records', imported.transactions.length)}`,
          categories: `${imported.categories.length} ${p(
            'plural.categories',
            imported.categories.length,
          )}`,
        }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('settings.importConfirm'),
            onPress: () => {
              const result = importData(imported);
              const parts = [t('settings.importedLine', { count: result.imported })];
              if (result.skipped > 0) {
                parts.push(t('settings.skippedLine', { count: result.skipped }));
              }
              if (result.reassigned > 0) {
                parts.push(t('settings.reassignedLine', { count: result.reassigned }));
              }
              Alert.alert(t('settings.importDone'), parts.join('\n'));
            },
          },
        ],
      );
    } catch (err) {
      if (String(err).includes('CANCELED')) return;
      Alert.alert(t('settings.importFailed'), String(err));
    }
  };

  const doReset = () => {
    Alert.alert(
      t('settings.resetTitle'),
      t('settings.resetText'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('settings.resetConfirm'), style: 'destructive', onPress: () => resetData() },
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
        <SectionTitle>{t('settings.money')}</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="cash"
            label={t('settings.baseCurrency')}
            value={`${base.code} ${base.symbol}`}
            onPress={onOpenCurrencies}
          />
          <Divider />
          <Row
            icon="percent"
            label={t('settings.currenciesRates')}
            value={`${data.settings.currencies.length}`}
            onPress={onOpenCurrencies}
          />
          <Divider />
          <Row
            icon="card"
            label={t('accounts.title')}
            value={`${data.accounts.length}`}
            onPress={onOpenAccounts}
          />
          <Divider />
          <Row
            icon="handshake"
            label={t('debts.title')}
            onPress={onOpenDebts}
          />
          <Divider />
          <Row
            icon="package"
            label={t('subscriptions.title')}
            value={`${data.subscriptions.filter((s) => s.active).length}`}
            onPress={onOpenSubscriptions}
          />
          <Divider />
          <Row
            icon="briefcase"
            label={t('work.title')}
            value={`${data.workDays.length}`}
            onPress={onOpenWork}
          />
          <Divider />
          <Row
            icon="tag"
            label={t('settings.categoriesTitle')}
            value={`${data.categories.length}`}
            onPress={onOpenCategories}
          />
          <Divider />
          <Row
            icon="target"
            label={t('settings.budgetsTitle')}
            value={`${Object.keys(data.budgets).length}`}
            onPress={onOpenBudgets}
          />
          <Divider />
          <Row
            icon="star"
            label={t('settings.goalsTitle')}
            value={`${data.goals.length}`}
            onPress={onOpenGoals}
          />
          <Divider />
          <Row
            icon="repeat"
            label={t('settings.recurringTitle')}
            value={`${data.recurring.length}`}
            onPress={onOpenRecurring}
          />
        </Card>

        <SectionTitle>{t('settings.remindersTitle')}</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="bell"
            label={t('settings.remindToggle')}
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
            icon="clock"
            label={t('settings.reminderTime')}
            value={`${String(reminder.hour).padStart(2, '0')}:${String(
              reminder.minute,
            ).padStart(2, '0')}`}
            onPress={() => setShowTime(true)}
          />
          <Divider />
          <Row
            icon="calendar"
            label={t('settings.digestToggle')}
            right={
              <Switch
                value={digest.enabled}
                onValueChange={toggleDigest}
                trackColor={{ false: colors.surfaceHi, true: `${colors.primary}AA` }}
                thumbColor={digest.enabled ? colors.primaryHi : colors.textMuted}
              />
            }
          />
          <Divider />
          <Row
            icon="clock"
            label={t('settings.digestTime')}
            value={`${String(digest.hour).padStart(2, '0')}:${String(
              digest.minute,
            ).padStart(2, '0')}`}
            onPress={() => setShowDigestTime(true)}
          />
          <Divider />
          <Row
            icon="chart"
            label={t('settings.notifStatus')}
            value={
              diag
                ? diag.permission === 'granted'
                  ? t('settings.notifStatusGranted')
                  : diag.permission === 'denied'
                    ? t('settings.notifStatusDenied')
                    : t('settings.notifStatusUnknown')
                : '—'
            }
          />
          <Divider />
          <Row
            icon="calendar"
            label={t('settings.notifScheduled')}
            value={String(diag?.scheduled ?? 0)}
          />
          <Divider />
          <Row icon="bell" label={t('settings.notifTest')} onPress={testNotification} />
          {diag?.permission === 'denied' ? (
            <>
              <Divider />
              <Row
                icon="settings"
                label={t('settings.notifOpenSettings')}
                onPress={openSystemSettings}
              />
            </>
          ) : null}
          <Text style={styles.notifHint}>{t('settings.notifHint')}</Text>
        </Card>

        <SectionTitle>{t('settings.appearanceTitle')}</SectionTitle>
        <Card style={styles.card}>
          <View style={styles.themeRow}>
            <Segmented
              value={mode}
              onChange={(key) => setMode(key as ThemeMode)}
              options={[
                { key: 'dark', label: t('settings.themeDark') },
                { key: 'light', label: t('settings.themeLight') },
                { key: 'system', label: t('settings.themeSystem') },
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

        <SectionTitle>{t('settings.accentTitle')}</SectionTitle>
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
                    accessibilityLabel={t('settings.accentAria', { hex })}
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
                <Text style={styles.hexButtonText}>{t('common.apply')}</Text>
              </Pressable>
            </View>
            {!hexValid ? (
              <Text style={styles.hexError}>{t('settings.accentInvalid')}</Text>
            ) : null}

            <View style={styles.accentFooter}>
              <Text style={styles.accentHint} numberOfLines={1}>
                {accent
                  ? t('settings.accentCustom', { hex: accent })
                  : t('settings.accentDefault')}
              </Text>
              <Pressable
                onPress={() => {
                  updateSettings({ accentColor: undefined });
                  setHexInput('');
                }}
                hitSlop={8}
              >
                <Text style={styles.accentReset}>{t('common.reset')}</Text>
              </Pressable>
            </View>
          </View>
        </Card>

        <SectionTitle>{t('settings.dataTitle')}</SectionTitle>
        <Card style={styles.card}>
          <Row
            icon="upload"
            label={busy ? t('settings.exporting') : t('settings.exportAction')}
            onPress={busy ? undefined : doExport}
          />
          <Divider />
          <Row icon="download" label={t('settings.importAction')} onPress={doImport} />
          <Divider />
          <Row
            icon="trash"
            label={t('settings.deleteAllAction')}
            onPress={doReset}
            danger
          />
        </Card>

        <View style={styles.about}>
          <Text style={styles.aboutTitle}>{t('settings.aboutBrand')} · 1.0.0</Text>
          <Text style={styles.aboutText}>
            {data.transactions.length} {p('plural.records', data.transactions.length)} ·{' '}
            {data.categories.length} {p('plural.categories', data.categories.length)} ·{' '}
            {data.settings.currencies.length}
          </Text>
          <Text style={styles.aboutText}>{t('settings.aboutNote')}</Text>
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
      <TimePickerModal
        visible={showDigestTime}
        hour={digest.hour}
        minute={digest.minute}
        onClose={() => setShowDigestTime(false)}
        onChange={changeDigestTime}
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
  notifHint: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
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
