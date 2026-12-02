import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarModal } from '../components/CalendarModal';
import { Icon, type IconName } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, EmptyState, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { withAlpha } from '../lib/accent';
import { CATEGORY_ICONS, normalizeIcon } from '../lib/icons';
import { convertCurrency, ratesFromCurrencies } from '../lib/accounts';
import { formatDateShort, todayISO } from '../lib/date';
import {
  goalPace,
  goalPeriodAmount,
  goalPlan,
  goalProgress,
  goalsSummary,
  type GoalProgress,
  type PacePeriod,
} from '../lib/goals';
import { formatMoney, formatNumber, parseAmountInput } from '../lib/money';
import { baseCurrencyOf, currencyByCode } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { categoryPalette, colors, radius, spacing, themedStyles } from '../theme';
import type { Account, CurrencyDef, Goal } from '../types';

const GOAL_EMOJIS: IconName[] = CATEGORY_ICONS;

type ContributionMode = 'deposit' | 'withdraw';

/** Слово периода для фраз темпа: «в неделю», «Аптасына», «weekly». */
const PERIOD_WORD_KEY: Record<PacePeriod, string> = {
  day: 'goals.perDay',
  week: 'goals.perWeek',
  month: 'goals.perMonth',
};

/**
 * Выбранный период темпа переживает закрытие экрана в пределах сессии
 * (на экран его переносит useState; в AsyncStorage не пишем).
 */
let sessionPacePeriod: PacePeriod = 'month';

export function GoalsScreen({ onClose }: { onClose: () => void }) {
  const {
    data,
    addGoal,
    updateGoal,
    deleteGoal,
    addGoalContribution,
    deleteGoalContribution,
  } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const base = baseCurrencyOf(data.settings);
  const rates = useMemo(
    () => ratesFromCurrencies(data.settings.currencies),
    [data.settings.currencies],
  );
  const items = useMemo(() => data.goals.map((g) => goalProgress(g)), [data.goals]);
  const summary = useMemo(
    () => goalsSummary(data.goals, rates, base.code),
    [data.goals, rates, base.code],
  );

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [detailGoalId, setDetailGoalId] = useState<string | null>(null);
  const [contribState, setContribState] = useState<{
    goal: Goal;
    mode: ContributionMode;
  } | null>(null);
  const [pacePeriod, setPacePeriod] = useState<PacePeriod>(sessionPacePeriod);

  const selectPacePeriod = (key: string) => {
    const next = key as PacePeriod;
    sessionPacePeriod = next;
    setPacePeriod(next);
  };

  const detailProgress = useMemo(
    () => items.find((item) => item.goal.id === detailGoalId) ?? null,
    [items, detailGoalId],
  );

  const openCreate = () => {
    setEditingGoal(null);
    setEditorOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setEditorOpen(true);
  };

  const confirmDeleteGoal = (goal: Goal) => {
    Alert.alert(t('goals.deleteTitle'), t('goals.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteGoal(goal.id);
          setEditorOpen(false);
          if (detailGoalId === goal.id) setDetailGoalId(null);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={t('goals.title')}
        onBack={onClose}
        rightLabel={t('goals.addAction')}
        onRight={openCreate}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {items.length > 0 ? (
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <Text style={styles.summaryLabel}>{t('goals.totalTitle')}</Text>
              <Text style={styles.summaryCount}>
                {t('home.goalsReachedCount', {
                  done: summary.reachedCount,
                  total: summary.totalCount,
                })}
              </Text>
            </View>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(summary.totalSavedBase, base)}
            </Text>
            <View style={styles.summaryTrack}>
              <View
                style={[
                  styles.summaryFill,
                  {
                    width: `${summary.totalSavedBase > 0 ? Math.max(summary.progress * 100, 2) : 0}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.summarySub}>
              {t('goals.summaryOf', {
                saved: formatMoney(summary.totalSavedBase, base),
                target: formatMoney(summary.totalTargetBase, base),
              })}
            </Text>
          </View>
        ) : null}

        {summary.activeCount > 0 ? (
          <View style={styles.paceControl}>
            <Text style={styles.paceControlLabel}>{t('goals.paceLabel')}</Text>
            <Segmented
              value={pacePeriod}
              onChange={selectPacePeriod}
              options={[
                { key: 'day', label: t('goals.periodDay') },
                { key: 'week', label: t('goals.periodWeek') },
                { key: 'month', label: t('goals.periodMonth') },
              ]}
            />
          </View>
        ) : null}

        {items.length === 0 ? (
          <EmptyState
            icon="🎯"
            title={t('goals.emptyTitle')}
            text={t('goals.emptyText')}
          />
        ) : (
          items.map((item) => {
            const currency = currencyByCode(data.settings, item.goal.currency);
            return (
              <GoalCard
                key={item.goal.id}
                item={item}
                currency={currency}
                pacePeriod={pacePeriod}
                onOpenDetail={() => setDetailGoalId(item.goal.id)}
                onDeposit={() => setContribState({ goal: item.goal, mode: 'deposit' })}
                onWithdraw={() => setContribState({ goal: item.goal, mode: 'withdraw' })}
              />
            );
          })
        )}
      </ScrollView>

      <GoalEditorModal
        visible={editorOpen}
        goal={editingGoal}
        defaultCurrency={base.code}
        currencies={data.settings.currencies}
        onClose={() => setEditorOpen(false)}
        onSave={(payload) => {
          if (editingGoal) updateGoal(editingGoal.id, payload);
          else addGoal(payload);
          setEditorOpen(false);
        }}
        onDelete={editingGoal ? () => confirmDeleteGoal(editingGoal) : undefined}
      />

      <GoalDetailModal
        item={detailProgress}
        currencies={data.settings.currencies}
        accounts={data.accounts}
        onClose={() => setDetailGoalId(null)}
        onEdit={(goal) => {
          setDetailGoalId(null);
          openEdit(goal);
        }}
        onDeposit={(goal) => setContribState({ goal, mode: 'deposit' })}
        onWithdraw={(goal) => setContribState({ goal, mode: 'withdraw' })}
        onDeleteContribution={(goalId, contribId) => {
          Alert.alert(
            t('goals.deleteContributionTitle'),
            t('goals.deleteContributionText'),
            [
              { text: t('common.cancel'), style: 'cancel' },
              {
                text: t('common.delete'),
                style: 'destructive',
                onPress: () => deleteGoalContribution(goalId, contribId),
              },
            ],
          );
        }}
      />

      <ContributionModal
        state={contribState}
        currencies={data.settings.currencies}
        accounts={data.accounts.filter((a) => !a.archived)}
        rates={rates}
        onClose={() => setContribState(null)}
        onSave={(goalId, payload) => {
          addGoalContribution(goalId, payload);
          setContribState(null);
        }}
      />
    </View>
  );
}

function GoalCard({
  item,
  currency,
  pacePeriod,
  onOpenDetail,
  onDeposit,
  onWithdraw,
}: {
  item: GoalProgress;
  currency: CurrencyDef;
  pacePeriod: PacePeriod;
  onOpenDetail: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
}) {
  const { t } = useT();
  const { goal, saved, remaining, progress, reached, overdue } = item;
  const [calcInput, setCalcInput] = useState('');
  const barColor = reached ? colors.income : goal.color;
  const pct = reached ? 100 : Math.round(progress * 100);

  const periodWord = t(PERIOD_WORD_KEY[pacePeriod]);
  const pace = goalPace(goal);
  const periodAmount = goalPeriodAmount(pace, pacePeriod);
  const plan = goalPlan(goal, pacePeriod, parseAmountInput(calcInput));

  return (
    <Pressable
      onPress={onOpenDetail}
      style={({ pressed }) => [styles.goalCard, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.goalTop}>
        <View style={[styles.avatar, { backgroundColor: withAlpha(goal.color, 0.16) }]}>
          <Icon
            name={normalizeIcon(goal.icon, goal.emoji, 'target')}
            size={22}
            color={goal.color}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.goalName} numberOfLines={1}>
            {goal.name}
          </Text>
          <View style={styles.badgeRow}>
            {reached ? (
              <View style={[styles.badge, { backgroundColor: withAlpha(colors.income, 0.16) }]}>
                <Text style={[styles.badgeText, { color: colors.income }]}>
                  {t('goals.reachedBadge')}
                </Text>
              </View>
            ) : overdue ? (
              <View style={[styles.badge, { backgroundColor: withAlpha(colors.expense, 0.16) }]}>
                <Text style={[styles.badgeText, { color: colors.expense }]}>
                  {t('goals.overdueBadge')}
                </Text>
              </View>
            ) : goal.deadline ? (
              <Text style={styles.deadlineText}>
                {t('goals.deadlineLabel', { date: formatDateShort(goal.deadline) })}
              </Text>
            ) : (
              <Text style={styles.deadlineText}>{t('goals.noDeadline')}</Text>
            )}
          </View>
        </View>
        <Text style={[styles.percentText, reached && { color: colors.income }]}>{pct}%</Text>
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${saved > 0 ? Math.max(progress * 100, 2) : 0}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <View style={styles.amountsRow}>
        <Text style={styles.savedText}>
          {t('goals.savedOfTarget', {
            saved: formatMoney(saved, currency),
            target: formatMoney(goal.targetAmount, currency),
          })}
        </Text>
        {!reached ? (
          <Text style={styles.remainingText}>
            {t('goals.left', { amount: formatMoney(remaining, currency) })}
          </Text>
        ) : null}
      </View>

      {!reached ? (
        goal.deadline ? (
          <View style={styles.paceBlock}>
            <Text style={styles.paceTitle} numberOfLines={2}>
              {t('goals.paceTitle', {
                amount: formatMoney(periodAmount ?? 0, currency),
                period: periodWord,
              })}
            </Text>
            <Text style={styles.paceMinor}>
              {t('goals.paceMinor', {
                day: formatMoney(pace.perDay ?? 0, currency),
                week: formatMoney(pace.perWeek ?? 0, currency),
                month: formatMoney(pace.perMonth ?? 0, currency),
              })}
            </Text>
          </View>
        ) : (
          <View style={styles.paceBlock}>
            <Text style={styles.paceMinor}>{t('goals.noDeadlinePace')}</Text>
          </View>
        )
      ) : null}

      {!reached ? (
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.calcBlock}>
          <Text style={styles.calcLabel}>{t('goals.ifSave', { period: periodWord })}</Text>
          <View style={styles.calcRow}>
            <TextInput
              value={calcInput}
              onChangeText={setCalcInput}
              keyboardType="decimal-pad"
              placeholder={t('goals.amount')}
              placeholderTextColor={colors.textMuted}
              style={styles.calcInput}
            />
            <Text style={styles.calcCurrency}>{currency.symbol}</Text>
          </View>
          {plan.reachDate ? (
            <>
              <Text style={styles.calcReach}>
                {t('goals.reachOn', { date: formatDateShort(plan.reachDate) })}
              </Text>
              {plan.fitsDeadline !== null ? (
                <Text
                  style={[
                    styles.calcStatus,
                    { color: plan.fitsDeadline ? colors.income : colors.expense },
                  ]}
                >
                  {plan.fitsDeadline
                    ? t('goals.fits')
                    : t('goals.shortfall', { amount: formatMoney(plan.shortfall, currency) })}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={styles.calcHint}>{t('goals.goalCalcHint')}</Text>
          )}
        </Pressable>
      ) : null}

      <View style={styles.cardActions}>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onDeposit();
          }}
          style={({ pressed }) => [
            styles.cardBtn,
            { backgroundColor: withAlpha(goal.color, 0.14) },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[styles.cardBtnText, { color: goal.color }]}>+ {t('goals.deposit')}</Text>
        </Pressable>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onWithdraw();
          }}
          style={({ pressed }) => [styles.cardBtn, styles.cardBtnGhost, pressed && { opacity: 0.75 }]}
        >
          <Text style={[styles.cardBtnText, { color: colors.textDim }]}>
            − {t('goals.withdraw')}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

function GoalEditorModal({
  visible,
  goal,
  defaultCurrency,
  currencies,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  goal: Goal | null;
  defaultCurrency: string;
  currencies: CurrencyDef[];
  onClose: () => void;
  onSave: (payload: Omit<Goal, 'id' | 'contributions'>) => void;
  onDelete?: () => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<IconName>('target');
  const [color, setColor] = useState<string>(categoryPalette[7]);
  const [target, setTarget] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [deadline, setDeadline] = useState<string | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(goal?.name ?? '');
    setEmoji(normalizeIcon(goal?.icon, goal?.emoji, 'target'));
    setColor(goal?.color ?? categoryPalette[7]);
    setTarget(goal ? String(goal.targetAmount).replace('.', ',') : '');
    setCurrency(goal?.currency ?? defaultCurrency);
    setDeadline(goal?.deadline);
    setCalendarOpen(false);
  }, [visible, goal, defaultCurrency]);

  const targetAmount = parseAmountInput(target);
  const canSave = name.trim().length > 0 && targetAmount > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetTitle}>
              {goal ? t('goals.editTitle') : t('goals.newTitle')}
            </Text>

            <Text style={styles.label}>{t('goals.name')}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('goals.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={40}
            />

            <Text style={styles.label}>{t('goals.targetAmount')}</Text>
            <TextInput
              value={target}
              onChangeText={setTarget}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('goals.currency')}</Text>
            <View style={styles.chips}>
              {currencies.map((c) => (
                <Pressable
                  key={c.code}
                  onPress={() => setCurrency(c.code)}
                  style={[styles.chip, c.code === currency && styles.chipActive]}
                >
                  <Text style={[styles.chipText, c.code === currency && styles.chipTextActive]}>
                    {c.code}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>{t('goals.deadline')}</Text>
            <View style={styles.deadlinePickerRow}>
              <Pressable
                onPress={() => setCalendarOpen(true)}
                style={[styles.input, styles.deadlineBtn]}
              >
                <Icon name="calendar" size={16} color={colors.textDim} />
                <Text style={styles.deadlineBtnText}>
                  {deadline ? formatDateShort(deadline) : t('goals.pickDate')}
                </Text>
              </Pressable>
              {deadline ? (
                <Pressable
                  onPress={() => setDeadline(undefined)}
                  style={styles.clearBtn}
                >
                  <Text style={styles.clearBtnText}>{t('goals.clearDeadline')}</Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.label}>{t('goals.emoji')}</Text>
            <View style={styles.emojiGrid}>
              {GOAL_EMOJIS.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setEmoji(item)}
                  style={[styles.emojiCell, item === emoji && styles.emojiCellActive]}
                >
                  <Icon name={item} size={22} color={item === emoji ? colors.primaryHi : colors.textDim} />
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>{t('goals.color')}</Text>
            <View style={styles.colorRow}>
              {categoryPalette.map((hex) => {
                const selected = hex.toUpperCase() === color.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => setColor(hex)}
                    style={[
                      styles.colorDot,
                      { backgroundColor: hex },
                      selected && styles.colorDotActive,
                    ]}
                  />
                );
              })}
            </View>

            <Button
              title={t('goals.save')}
              disabled={!canSave}
              onPress={() => {
                if (!canSave) return;
                onSave({
                  name: name.trim(),
                  emoji: emoji || '🎯',
                  color,
                  targetAmount,
                  currency,
                  deadline,
                });
              }}
              style={{ marginTop: spacing.lg }}
            />
            {onDelete ? (
              <Button
                title={t('goals.deleteGoal')}
                variant="ghost"
                onPress={onDelete}
                textStyle={{ color: colors.expense }}
                style={{ marginTop: spacing.sm, backgroundColor: 'transparent' }}
              />
            ) : null}
          </ScrollView>

          <CalendarModal
            visible={calendarOpen}
            inline
            allowFuture
            value={deadline ?? todayISO()}
            onClose={() => setCalendarOpen(false)}
            onSelect={setDeadline}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function GoalDetailModal({
  item,
  currencies,
  accounts,
  onClose,
  onEdit,
  onDeposit,
  onWithdraw,
  onDeleteContribution,
}: {
  item: GoalProgress | null;
  currencies: CurrencyDef[];
  accounts: Account[];
  onClose: () => void;
  onEdit: (goal: Goal) => void;
  onDeposit: (goal: Goal) => void;
  onWithdraw: (goal: Goal) => void;
  onDeleteContribution: (goalId: string, contributionId: string) => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  if (!item) return null;
  const { goal, saved, remaining, progress, reached } = item;
  const currency =
    currencies.find((c) => c.code === goal.currency) ?? currencies[0];
  const sortedContribs = [...goal.contributions].sort((a, b) => {
    if (a.date === b.date) return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    return a.date < b.date ? 1 : -1;
  });

  return (
    <Modal
      visible={!!item}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <View style={styles.detailHeader}>
            <View style={[styles.avatar, { backgroundColor: withAlpha(goal.color, 0.16) }]}>
              <Icon
                name={normalizeIcon(goal.icon, goal.emoji, 'target')}
                size={22}
                color={goal.color}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailTitle} numberOfLines={1}>
                {goal.name}
              </Text>
              <Text style={styles.detailSub}>
                {t('goals.savedOfTarget', {
                  saved: formatMoney(saved, currency),
                  target: formatMoney(goal.targetAmount, currency),
                })}
                {!reached
                  ? ` · ${t('goals.left', { amount: formatMoney(remaining, currency) })}`
                  : ` · ${t('goals.reachedBadge')}`}
              </Text>
            </View>
            <Pressable onPress={() => onEdit(goal)} hitSlop={8}>
              <Text style={styles.editLink}>{t('goals.edit')}</Text>
            </Pressable>
          </View>

          <View style={[styles.track, { marginBottom: spacing.md }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${saved > 0 ? Math.max(progress * 100, 2) : 0}%`,
                  backgroundColor: reached ? colors.income : goal.color,
                },
              ]}
            />
          </View>

          <View style={[styles.cardActions, { marginTop: 0, marginBottom: spacing.md }]}>
            <Pressable
              onPress={() => onDeposit(goal)}
              style={({ pressed }) => [
                styles.cardBtn,
                { backgroundColor: withAlpha(goal.color, 0.14) },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={[styles.cardBtnText, { color: goal.color }]}>
                + {t('goals.deposit')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onWithdraw(goal)}
              style={({ pressed }) => [
                styles.cardBtn,
                styles.cardBtnGhost,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={[styles.cardBtnText, { color: colors.textDim }]}>
                − {t('goals.withdraw')}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.historyTitle}>{t('goals.history')}</Text>
          <ScrollView style={styles.historyList} showsVerticalScrollIndicator={false}>
            {sortedContribs.length === 0 ? (
              <Text style={styles.historyEmpty}>{t('goals.historyEmpty')}</Text>
            ) : (
              sortedContribs.map((c) => {
                const account = c.accountId
                  ? accounts.find((a) => a.id === c.accountId)
                  : undefined;
                const isWithdraw = c.amount < 0;
                return (
                  <View key={c.id} style={styles.contribRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contribMeta}>
                        {formatDateShort(c.date)}
                        {account ? ` · ${account.emoji} ${account.name}` : ''}
                      </Text>
                      {c.note ? <Text style={styles.contribNote}>{c.note}</Text> : null}
                    </View>
                    <Text
                      style={[
                        styles.contribAmount,
                        { color: isWithdraw ? colors.expense : colors.income },
                      ]}
                    >
                      {isWithdraw ? '−' : '+'}
                      {formatMoney(Math.abs(c.amount), currency)}
                    </Text>
                    <Pressable
                      onPress={() => onDeleteContribution(goal.id, c.id)}
                      hitSlop={8}
                      style={styles.contribDelete}
                    >
                      <Icon name="close" size={14} color={colors.textMuted} />
                    </Pressable>
                  </View>
                );
              })
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ContributionModal({
  state,
  currencies,
  accounts,
  rates,
  onClose,
  onSave,
}: {
  state: { goal: Goal; mode: ContributionMode } | null;
  currencies: CurrencyDef[];
  accounts: Account[];
  rates: Record<string, number>;
  onClose: () => void;
  onSave: (
    goalId: string,
    payload: { amount: number; date: string; accountId?: string; note: string },
  ) => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<ContributionMode>('deposit');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState<string | undefined>(undefined);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (!state) return;
    setMode(state.mode);
    setAmountStr('');
    setAccountId(accounts[0]?.id);
    setDate(todayISO());
    setNote('');
    setCalendarOpen(false);
  }, [state, accounts]);

  if (!state) return null;
  const { goal } = state;
  const goalCurrency =
    currencies.find((c) => c.code === goal.currency) ?? currencies[0];
  const amount = parseAmountInput(amountStr);
  const selectedAccount = accountId
    ? accounts.find((a) => a.id === accountId)
    : undefined;
  const accountDelta =
    selectedAccount && amount > 0
      ? convertCurrency(amount, goal.currency, selectedAccount.currency, rates)
      : 0;
  const accountCurrency = selectedAccount
    ? currencies.find((c) => c.code === selectedAccount.currency)
    : undefined;

  return (
    <Modal
      visible={!!state}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetTitle}>
              {goal.name}
            </Text>

            <Segmented
              value={mode}
              onChange={(key) => setMode(key as ContributionMode)}
              options={[
                { key: 'deposit', label: t('goals.deposit'), color: colors.income },
                { key: 'withdraw', label: t('goals.withdraw'), color: colors.expense },
              ]}
            />

            <Text style={styles.label}>
              {t('goals.amount')} ({goalCurrency?.code ?? goal.currency})
            </Text>
            <TextInput
              value={amountStr}
              onChangeText={setAmountStr}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
            />

            <Text style={styles.label}>{t('goals.account')}</Text>
            <View style={styles.chips}>
              <Pressable
                onPress={() => setAccountId(undefined)}
                style={[styles.chip, !accountId && styles.chipActive]}
              >
                <Text style={[styles.chipText, !accountId && styles.chipTextActive]}>
                  {t('goals.noAccount')}
                </Text>
              </Pressable>
              {accounts.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => setAccountId(a.id)}
                  style={[styles.chip, a.id === accountId && styles.chipActive]}
                >
                  <Text style={[styles.chipText, a.id === accountId && styles.chipTextActive]}>
                    {a.name}
                  </Text>
                </Pressable>
              ))}
            </View>

            {selectedAccount && accountDelta > 0 ? (
              <Text style={styles.accountHint}>
                {mode === 'deposit'
                  ? t('goals.accountEffectOut', {
                      account: selectedAccount.name,
                      amount: formatMoney(
                        accountDelta,
                        accountCurrency ?? { symbol: selectedAccount.currency },
                      ),
                    })
                  : t('goals.accountEffectIn', {
                      account: selectedAccount.name,
                      amount: formatMoney(
                        accountDelta,
                        accountCurrency ?? { symbol: selectedAccount.currency },
                      ),
                    })}
              </Text>
            ) : null}

            <Text style={styles.label}>{t('goals.date')}</Text>
            <Pressable
              onPress={() => setCalendarOpen(true)}
              style={[styles.input, styles.deadlineBtn]}
            >
              <Icon name="calendar" size={16} color={colors.textDim} />
              <Text style={styles.deadlineBtnText}>{formatDateShort(date)}</Text>
            </Pressable>

            <Text style={styles.label}>{t('goals.note')}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('goals.notePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={60}
            />

            <Button
              title={t('goals.save')}
              disabled={amount <= 0}
              onPress={() => {
                if (amount <= 0) return;
                onSave(goal.id, {
                  amount: mode === 'withdraw' ? -amount : amount,
                  date,
                  accountId,
                  note: note.trim(),
                });
              }}
              style={{ marginTop: spacing.lg }}
            />
          </ScrollView>

          <CalendarModal
            visible={calendarOpen}
            inline
            value={date}
            onClose={() => setCalendarOpen(false)}
            onSelect={setDate}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: { color: colors.cardMuted, fontSize: 12 },
  summaryCount: { color: colors.cardMuted, fontSize: 12, fontWeight: '600' },
  summaryValue: {
    color: colors.cardText,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.8,
  },
  summaryTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  summaryFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#7EE2B8',
  },
  summarySub: { color: colors.cardMuted, fontSize: 12, marginTop: 8 },
  paceControl: { marginBottom: spacing.lg },
  paceControlLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  goalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 22 },
  goalName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  deadlineText: { color: colors.textMuted, fontSize: 12 },
  percentText: { color: colors.text, fontSize: 16, fontWeight: '800' },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  fill: { height: 7, borderRadius: 4 },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  savedText: { color: colors.textDim, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  remainingText: { color: colors.textMuted, fontSize: 12 },
  paceBlock: { marginTop: spacing.md },
  paceTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 25,
  },
  paceMinor: { color: colors.textMuted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  calcBlock: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  calcLabel: { color: colors.textMuted, fontSize: 12 },
  calcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  calcInput: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    fontSize: 15,
  },
  calcCurrency: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  calcReach: { color: colors.textDim, fontSize: 13, fontWeight: '600', marginTop: spacing.sm },
  calcStatus: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  calcHint: { color: colors.textMuted, fontSize: 12, marginTop: spacing.sm },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  cardBtn: {
    flex: 1,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBtnGhost: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  cardBtnText: { fontSize: 13, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: '88%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: spacing.md },
  label: { color: colors.textMuted, fontSize: 12, marginTop: spacing.md, marginBottom: spacing.sm },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
  deadlinePickerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  deadlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deadlineBtnText: { color: colors.text, fontSize: 15 },
  clearBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  clearBtnText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  emojiCell: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiCellActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  emojiGlyph: { fontSize: 20 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  colorDotActive: { borderWidth: 2.5, borderColor: colors.text },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  detailTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  detailSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  editLink: { color: colors.primaryHi, fontSize: 14, fontWeight: '600' },
  historyTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: spacing.sm },
  historyList: { maxHeight: 260 },
  historyEmpty: { color: colors.textMuted, fontSize: 13, paddingVertical: spacing.md },
  contribRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
  },
  contribMeta: { color: colors.textDim, fontSize: 12 },
  contribNote: { color: colors.text, fontSize: 14, marginTop: 2 },
  contribAmount: { fontSize: 14, fontWeight: '700' },
  contribDelete: { padding: 4 },
  accountHint: { color: colors.textDim, fontSize: 12, marginTop: spacing.sm },
}));
