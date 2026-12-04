import { themedStyles } from '../theme';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';

import { Icon, type IconName } from '../components/Icon';
import { useT } from '../i18n';
import { TimePickerModal } from '../components/TimePickerModal';
import { Card, Divider, SectionTitle, Segmented } from '../components/ui';
import {
  ACCENT_PRESETS,
  readableTextColor,
} from '../lib/accent';
import { exportBackup, pickBackupFile } from '../lib/backup';
import { exportPdfReport, pickPdfBackup } from '../lib/pdfExport';
import {
  getNotificationDiagnostics,
  openSystemSettings,
  requestNotificationPermission,
  type NotificationDiagnostics,
} from '../lib/notifications';
import { baseCurrencyOf } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { ThemeMode } from '../theme/palettes';
import { colors, radius, spacing } from '../theme';

const LANGUAGE_OPTIONS = [
  { value: 'system' as const, labelKey: 'settings.languageSystem' },
  { value: 'ru' as const, labelKey: 'settings.languageRu' },
  { value: 'kk' as const, labelKey: 'settings.languageKk' },
  { value: 'en' as const, labelKey: 'settings.languageEn' },
];

function AccentSwatch({
  hex,
  selected,
  onPress,
}: {
  hex: string;
  selected: boolean;
  onPress: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(selected ? 1.12 : 1)).current;
  const checkOpacity = useRef(new Animated.Value(selected ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      scale.setValue(selected ? 1.12 : 1);
      checkOpacity.setValue(selected ? 1 : 0);
      return;
    }
    Animated.spring(scale, {
      toValue: selected ? 1.12 : 1,
      useNativeDriver: true,
      friction: 7,
      tension: 120,
    }).start();
    Animated.timing(checkOpacity, {
      toValue: selected ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [selected, reducedMotion, scale, checkOpacity]);

  const checkColor = readableTextColor(hex);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={hex}
      hitSlop={4}
    >
      <Animated.View
        style={[
          styles.accentDotWrap,
          selected && { borderColor: hex },
          { transform: [{ scale }] },
        ]}
      >
        <View style={[styles.accentDot, { backgroundColor: hex }]} />
        <Animated.View style={[styles.accentCheck, { opacity: checkOpacity }]} pointerEvents="none">
          <Icon name="check" size={14} color={checkColor} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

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
  const { mode, setMode } = useTheme();
  const { t, p } = useT();
  const [showTime, setShowTime] = useState(false);
  const [showDigestTime, setShowDigestTime] = useState(false);
  const [diag, setDiag] = useState<NotificationDiagnostics | null>(null);
  const [busy, setBusy] = useState(false);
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

  const pdfErrorText = (error: 'no-backup' | 'corrupt' | 'checksum' | 'invalid') => {
    switch (error) {
      case 'no-backup':
        return t('settings.pdfErrorNoBackup');
      case 'checksum':
        return t('settings.pdfErrorChecksum');
      case 'invalid':
        return t('settings.pdfErrorInvalid');
      default:
        return t('settings.pdfErrorCorrupt');
    }
  };

  const doPdfExport = async () => {
    try {
      setBusy(true);
      await exportPdfReport(data);
    } catch (err) {
      Alert.alert(t('settings.pdfExportFailedTitle'), String(err));
    } finally {
      setBusy(false);
    }
  };

  const doPdfImport = async () => {
    try {
      setBusy(true);
      const result = await pickPdfBackup();
      if (!result.ok) {
        if (result.error === 'cancelled') return;
        Alert.alert(t('settings.pdfImportFailedTitle'), pdfErrorText(result.error));
        return;
      }
      const { preview } = result;
      Alert.alert(
        t('settings.pdfPreviewTitle'),
        t('settings.pdfPreviewText', {
          txs: String(preview.transactions),
          accounts: String(preview.accounts),
          period: preview.period ?? '—',
        }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('settings.pdfImportConfirm'),
            onPress: () => {
              importData(result.data);
              Alert.alert(
                t('settings.pdfImportDoneTitle'),
                t('settings.pdfImportDoneText'),
              );
            },
          },
        ],
      );
    } catch (err) {
      Alert.alert(t('settings.pdfImportFailedTitle'), String(err));
    } finally {
      setBusy(false);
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
              {ACCENT_PRESETS.map((hex) => (
                <AccentSwatch
                  key={hex}
                  hex={hex}
                  selected={
                    (data.settings.accentColor ?? ACCENT_PRESETS[0]).toUpperCase() ===
                    hex.toUpperCase()
                  }
                  onPress={() => updateSettings({ accentColor: hex })}
                />
              ))}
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
            icon="list"
            label={busy ? t('settings.pdfExporting') : t('settings.pdfExport')}
            onPress={busy ? undefined : doPdfExport}
          />
          <Divider />
          <Row
            icon="download"
            label={busy ? t('settings.pdfImporting') : t('settings.pdfImport')}
            onPress={busy ? undefined : doPdfImport}
          />
          <Divider />
          <Row
            icon="trash"
            label={t('settings.deleteAllAction')}
            onPress={doReset}
            danger
          />
        </Card>

        <View style={styles.about}>
          <Text style={styles.aboutTitle}>{t('settings.aboutBrand')}</Text>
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
  accentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  accentDotWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentDot: { width: 32, height: 32, borderRadius: 16 },
  accentCheck: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  about: { marginTop: spacing.xl, paddingHorizontal: 4 },
  aboutTitle: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  aboutText: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18,
  },
}));
