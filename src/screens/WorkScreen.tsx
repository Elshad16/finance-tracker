import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarModal } from '../components/CalendarModal';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, EmptyState, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { formatDateShort, todayISO, weekdayMinis } from '../lib/date';
import { formatMoney, formatNumber, parseAmountInput } from '../lib/money';
import {
  aggregateWork,
  dayMinutes,
  hourlyRates,
  validateIntervals,
  WORK_INCOME_CATEGORY_ID,
  type WorkInterval,
} from '../lib/work';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing } from '../theme';
import type { Account, WorkDay } from '../types';

type Period = 'week' | 'month' | 'all';

function isoAddDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

export function WorkScreen({ onClose }: { onClose: () => void }) {
  const {
    data,
    addWorkDay,
    updateWorkDay,
    deleteWorkDay,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const [period, setPeriod] = useState<Period>('month');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WorkDay | null>(null);

  const today = todayISO();
  const base = data.settings.currencies.find((c) => c.code === data.settings.baseCurrency) ?? {
    code: data.settings.baseCurrency,
    symbol: data.settings.baseCurrency,
    rate: 1,
    name: '',
  };

  const range = useMemo(() => {
    if (period === 'all') return { from: undefined as string | undefined, to: undefined };
    if (period === 'week') return { from: isoAddDays(today, -6), to: today };
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }, [period, today]);

  const aggregate = useMemo(
    () => aggregateWork(data.workDays, range.from, range.to),
    [data.workDays, range.from, range.to],
  );

  const sortedDays = useMemo(
    () => [...data.workDays].sort((a, b) => (a.date < b.date ? 1 : -1)),
    [data.workDays],
  );

  const askDelete = (day: WorkDay) => {
    Alert.alert(t('work.deleteTitle'), t('work.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          if (day.transactionId) deleteTransaction(day.transactionId);
          deleteWorkDay(day.id);
        },
      },
    ]);
  };

  const save = (
    payload: Pick<WorkDay, 'date' | 'income' | 'expenses' | 'intervals' | 'note'>,
    reflect: boolean,
    accountId: string,
  ) => {
    const buildTx = () => ({
      type: 'income' as const,
      amount: payload.income,
      currency: base.code,
      rate: base.rate > 0 ? base.rate : 1,
      categoryId: WORK_INCOME_CATEGORY_ID,
      accountId,
      date: payload.date,
      note: payload.note || t('work.title'),
    });

    if (editing) {
      let txId = editing.transactionId;
      if (reflect) {
        if (txId) updateTransaction(txId, buildTx());
        else txId = addTransaction(buildTx());
      } else if (txId) {
        deleteTransaction(txId);
        txId = undefined;
      }
      updateWorkDay(editing.id, {
        ...payload,
        accountId: reflect ? accountId : undefined,
        transactionId: reflect ? txId : undefined,
      });
    } else {
      const id = addWorkDay({
        ...payload,
        accountId: reflect ? accountId : undefined,
        transactionId: undefined,
      });
      if (reflect) {
        const txId = addTransaction(buildTx());
        updateWorkDay(id, { transactionId: txId });
      }
    }
    setEditorOpen(false);
  };

  const weekdayMax = Math.max(...aggregate.weekdayRates, 1);

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={t('work.title')}
        onBack={onClose}
        rightLabel={t('work.addAction')}
        onRight={() => {
          setEditing(null);
          setEditorOpen(true);
        }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Segmented
          value={period}
          options={[
            { key: 'week', label: t('work.periodWeek') },
            { key: 'month', label: t('work.periodMonth') },
            { key: 'all', label: t('work.periodAll') },
          ]}
          onChange={(key) => setPeriod(key as Period)}
        />

        <View style={styles.heroCard}>
          <Text style={styles.heroLabel}>{t('work.totalIncome')}</Text>
          <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(aggregate.income, base)}
          </Text>
          <Text style={styles.heroMeta}>
            {formatNumber(aggregate.hours, 1)} {t('work.hours').toLowerCase()}
          </Text>
        </View>

        <View style={styles.grid2}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('work.perHour')}</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(aggregate.grossPerHour, base)}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('work.netPerHour')}</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(aggregate.netPerHour, base)}
            </Text>
          </View>
        </View>

        <View style={styles.grid2}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('work.perWorkday')}</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(aggregate.avgIncomePerDay, base)}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{t('work.bestDay')}</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {aggregate.bestDay ? formatMoney(aggregate.bestDay.rate, base) : '—'}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>{t('work.byWeekday')}</Text>
        <View style={styles.weekdayChart}>
          {weekdayMinis().map((label, index) => (
            <View key={label} style={styles.weekdayCol}>
              <View style={styles.weekdayTrack}>
                <View
                  style={[
                    styles.weekdayFill,
                    {
                      height: `${Math.max((aggregate.weekdayRates[index] / weekdayMax) * 100, 2)}%`,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.weekdayLabel}>{label}</Text>
            </View>
          ))}
        </View>

        {sortedDays.length === 0 ? (
          <EmptyState icon="💼" title={t('work.empty')} text={t('work.emptyHint')} />
        ) : (
          sortedDays.map((day) => {
            const rate = hourlyRates(day);
            return (
              <Pressable
                key={day.id}
                onPress={() => {
                  setEditing(day);
                  setEditorOpen(true);
                }}
                onLongPress={() => askDelete(day)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowDate}>{formatDateShort(day.date)}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {formatNumber(rate.hours, 1)} ч · {formatMoney(rate.gross, base)}
                    
                  </Text>
                </View>
                <Text style={styles.rowIncome} numberOfLines={1}>
                  {formatMoney(day.income, base)}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <WorkEditor
        visible={editorOpen}
        day={editing}
        accounts={data.accounts}
        baseCode={base.code}
        onClose={() => setEditorOpen(false)}
        onSave={save}
        onDelete={editing ? () => askDelete(editing) : undefined}
      />
    </View>
  );
}

function WorkEditor({
  visible,
  day,
  accounts,
  baseCode,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  day: WorkDay | null;
  accounts: Account[];
  baseCode: string;
  onClose: () => void;
  onSave: (
    payload: Pick<WorkDay, 'date' | 'income' | 'expenses' | 'intervals' | 'note'>,
    reflect: boolean,
    accountId: string,
  ) => void;
  onDelete?: () => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const activeAccounts = accounts.filter((a) => !a.archived);
  const [date, setDate] = useState(todayISO());
  const [income, setIncome] = useState('');
  const [expenses, setExpenses] = useState('');
  const [intervals, setIntervals] = useState<WorkInterval[]>([{ start: '09:00', end: '18:00' }]);
  const [note, setNote] = useState('');
  const [reflect, setReflect] = useState(false);
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? 'main');
  const [calendarOpen, setCalendarOpen] = useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setDate(day?.date ?? todayISO());
    setIncome(day ? String(day.income).replace('.', ',') : '');
    setExpenses(day && day.expenses > 0 ? String(day.expenses).replace('.', ',') : '');
    setIntervals(
      day && day.intervals.length > 0
        ? day.intervals.map((i) => ({ ...i }))
        : [{ start: '09:00', end: '18:00' }],
    );
    setNote(day?.note ?? '');
    setReflect(!!day?.transactionId);
    setAccountId(day?.accountId ?? activeAccounts[0]?.id ?? 'main');
    setCalendarOpen(false);
  }, [visible, day]);

  const parsedIncome = parseAmountInput(income);
  const parsedExpenses = parseAmountInput(expenses);
  const canSave = parsedIncome > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>
            {day ? t('work.editTitle') : t('work.newTitle')}
          </Text>

          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.label}>{t('work.date')}</Text>
            <Pressable onPress={() => setCalendarOpen(true)} style={styles.dateButton}>
              <Text style={styles.dateText}>{formatDateShort(date)}</Text>
            </Pressable>

            <Text style={styles.label}>
              {t('work.income')}, {baseCode}
            </Text>
            <TextInput
              value={income}
              onChangeText={setIncome}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('work.expenses')}</Text>
            <TextInput
              value={expenses}
              onChangeText={setExpenses}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.hintText}>{t('work.expensesHint')}</Text>

            <Text style={styles.label}>{t('work.intervals')}</Text>
            {intervals.map((interval, index) => (
              <View key={`${index}-${interval.start}`} style={styles.intervalRow}>
                <TextInput
                  value={interval.start}
                  onChangeText={(value) =>
                    setIntervals((prev) =>
                      prev.map((item, i) => (i === index ? { ...item, start: value } : item)),
                    )
                  }
                  placeholder="09:00"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, styles.intervalInput]}
                  maxLength={5}
                />
                <Text style={styles.intervalDash}>—</Text>
                <TextInput
                  value={interval.end}
                  onChangeText={(value) =>
                    setIntervals((prev) =>
                      prev.map((item, i) => (i === index ? { ...item, end: value } : item)),
                    )
                  }
                  placeholder="18:00"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, styles.intervalInput]}
                  maxLength={5}
                />
                <Pressable
                  onPress={() =>
                    setIntervals((prev) => prev.filter((_, i) => i !== index))
                  }
                  hitSlop={6}
                  style={styles.intervalRemove}
                >
                  <Icon name="close" size={18} color={colors.expense} />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={() =>
                setIntervals((prev) => [...prev, { start: '09:00', end: '18:00' }])
              }
              style={styles.addInterval}
            >
              <Text style={styles.addIntervalText}>{t('work.addInterval')}</Text>
            </Pressable>

            <Text style={styles.label}>{t('work.note')}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('work.notePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={120}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>{t('work.reflect')}</Text>
                <Text style={styles.switchHint}>{t('work.reflectHint')}</Text>
              </View>
              <Switch
                value={reflect}
                onValueChange={setReflect}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.bgElevated}
              />
            </View>

            {reflect ? (
              <>
                <Text style={styles.label}>{t('work.account')}</Text>
                <View style={styles.chips}>
                  {activeAccounts.map((a) => (
                    <Pressable
                      key={a.id}
                      onPress={() => setAccountId(a.id)}
                      style={[styles.chip, a.id === accountId && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, a.id === accountId && styles.chipTextActive]}
                      >
                        {a.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <Button
              title={t('work.save')}
              onPress={() => {
                if (!canSave) return;
                if (validateIntervals(intervals) !== 'ok') {
                  Alert.alert(t('work.title'), t('work.invalid'));
                  return;
                }
                if (dayMinutes({ intervals }) <= 0) {
                  Alert.alert(t('work.title'), t('work.invalid'));
                  return;
                }
                onSave(
                  {
                    date,
                    income: parsedIncome,
                    expenses: parsedExpenses > 0 ? parsedExpenses : 0,
                    intervals: intervals.map((i) => ({
                      start: i.start.trim(),
                      end: i.end.trim(),
                    })),
                    note: note.trim(),
                  },
                  reflect,
                  accountId,
                );
              }}
              disabled={!canSave}
              style={{ flex: 1 }}
            />
            {onDelete ? (
              <Pressable onPress={onDelete} hitSlop={6} style={styles.footerDelete}>
                <Text style={styles.footerDeleteText}>{t('common.delete')}</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>

        {calendarOpen ? (
          <CalendarModal
            inline
            visible
            value={date}
            onClose={() => setCalendarOpen(false)}
            onSelect={(iso) => {
              setDate(iso);
              setCalendarOpen(false);
            }}
          />
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  heroCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginTop: spacing.md,
  },
  heroLabel: { color: colors.cardMuted, fontSize: 12 },
  heroValue: {
    color: colors.cardText,
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.8,
  },
  heroMeta: { color: colors.cardMuted, fontSize: 12, marginTop: 4 },
  grid2: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
  },
  statLabel: { color: colors.textMuted, fontSize: 11 },
  statValue: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  weekdayChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    height: 90,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
  },
  weekdayCol: { flex: 1, alignItems: 'center', gap: 4 },
  weekdayTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  weekdayFill: { width: '100%', borderRadius: radius.sm },
  weekdayLabel: { color: colors.textMuted, fontSize: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  rowDate: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  rowIncome: { color: colors.income, fontSize: 15, fontWeight: '700', maxWidth: 140 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingBottom: spacing.lg },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  footerDelete: { height: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  footerDeleteText: { color: colors.expense, fontSize: 14, fontWeight: '600' },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  hintText: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  intervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  intervalInput: { flex: 1, textAlign: 'center' },
  intervalDash: { color: colors.textMuted, fontSize: 16 },
  intervalRemove: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intervalRemoveText: { color: colors.expense, fontSize: 20 },
  addInterval: { paddingVertical: spacing.sm },
  addIntervalText: { color: colors.primaryHi, fontSize: 14, fontWeight: '600' },
  dateButton: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  dateText: { color: colors.text, fontSize: 15 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  switchLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  switchHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontSize: 13 },
  chipTextActive: { color: colors.onPrimary, fontWeight: '700' },
}));
