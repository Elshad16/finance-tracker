import { themedStyles } from '../theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CurrencyPickerModal } from '../components/CurrencyPicker';
import { Icon, type IconName } from '../components/Icon';
import { useT } from '../i18n';
import {
  accountBalance,
  convertCurrency,
  filterByAccount,
  ratesFromCurrencies,
  totalBalanceInBase,
} from '../lib/accounts';
import { categoryName } from '../i18n/labels';
import { normalizeIcon } from '../lib/icons';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { TxRow } from '../components/TxRow';
import { GlassPanel } from '../components/GlassPanel';
import { GradientCard } from '../components/GradientCard';
import { EmptyState, Chip, SectionTitle } from '../components/ui';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { budgetProgress } from '../lib/budgets';
import { currentMonthKey, formatDateShort, monthTitle, todayISO } from '../lib/date';
import { debtsSummary } from '../lib/debts';
import { subscriptionsSummary } from '../lib/subscriptions';
import { aggregateWork } from '../lib/work';
import { goalsSummary } from '../lib/goals';
import { formatMoney, formatNumber } from '../lib/money';
import {
  baseCurrencyOf,
  categoryOf,
  currencyByCode,
  filterByMonth,
  sortByDateDesc,
  totalsOf,
} from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { Transaction, TxType } from '../types';
import { colors, radius, spacing } from '../theme';

const CONTENT_MAX_WIDTH = 560;

export function HomeScreen({
  monthKey,
  onChangeMonth,
  onAdd,
  onOpenTx,
  onOpenAll,
  onOpenBudgets,
  onOpenGoals,
  onOpenDebts,
  onOpenSubscriptions,
  onOpenWork,
  onOpenAccounts,
  accountFilter,
  onChangeAccountFilter,
}: {
  monthKey: string;
  onChangeMonth: (key: string) => void;
  onAdd: (type: TxType) => void;
  onOpenTx: (tx: Transaction) => void;
  onOpenAll: () => void;
  onOpenBudgets: () => void;
  onOpenGoals: () => void;
  onOpenDebts: () => void;
  onOpenSubscriptions: () => void;
  onOpenWork: () => void;
  onOpenAccounts: () => void;
  accountFilter: string;
  onChangeAccountFilter: (accountId: string) => void;
}) {
  const { data, updateSettings } = useApp();
  const { t } = useT();
  const base = baseCurrencyOf(data.settings);
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - spacing.lg * 2, CONTENT_MAX_WIDTH);
  const pagerRef = useRef<any>(null);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);

  const displayCode = data.settings.displayCurrency ?? base.code;
  const display =
    data.settings.currencies.find((c) => c.code === displayCode) ?? base;
  const displayRate = display.rate > 0 ? display.rate : 1;
  const toDisplay = (value: number) =>
    display.code === base.code ? value : value / displayRate;
  const inDisplay = (value: number) => formatMoney(toDisplay(value), display);

  const accountTxs = useMemo(
    () => filterByAccount(data.transactions, accountFilter),
    [data.transactions, accountFilter],
  );
  const recent = useMemo(() => sortByDateDesc(accountTxs).slice(0, 6), [accountTxs]);

  const budgets = useMemo(
    () =>
      budgetProgress(accountTxs, data.budgets, monthKey, data.categories).slice(0, 3),
    [accountTxs, data.budgets, data.categories, monthKey],
  );
  const rates = useMemo(
    () => ratesFromCurrencies(data.settings.currencies),
    [data.settings.currencies],
  );
  const goalsInfo = useMemo(
    () => goalsSummary(data.goals, rates, base.code),
    [data.goals, rates, base.code],
  );

  const workInfo = useMemo(
    () => aggregateWork(data.workDays, `${currentMonthKey()}-01`, todayISO()),
    [data.workDays],
  );

  const subscriptionsInfo = useMemo(
    () => subscriptionsSummary(data.subscriptions, rates, base.code),
    [data.subscriptions, rates, base.code],
  );

  const debtsInfo = useMemo(
    () => debtsSummary(data.debts, rates, base.code),
    [data.debts, rates, base.code],
  );

  const walletPages = useMemo(() => {
    const ratioOf = (income: number, expense: number) =>
      income > 0 ? Math.min(expense / income, 1) : 0;

    const allMonth = totalsOf(filterByMonth(data.transactions, monthKey));
    const allBalance = totalBalanceInBase(
      data.accounts,
      data.transactions,
      data.transfers,
      rates,
      data.goals,
    );

    const pages = [
      {
        id: 'all',
        label: t('home.totalBalance'),
        balance: allBalance,
        income: allMonth.income,
        expense: allMonth.expense,
        ratio: ratioOf(allMonth.income, allMonth.expense),
      },
    ];

    for (const account of data.accounts.filter((item) => !item.archived)) {
      const accountTotals = totalsOf(
        filterByMonth(filterByAccount(data.transactions, account.id), monthKey),
      );
      const balance = convertCurrency(
        accountBalance(account, data.transactions, data.transfers, rates, data.goals),
        account.currency,
        base.code,
        rates,
      );
      pages.push({
        id: account.id,
        label: account.name,
        balance,
        income: accountTotals.income,
        expense: accountTotals.expense,
        ratio: ratioOf(accountTotals.income, accountTotals.expense),
      });
    }
    return pages;
  }, [
    data.accounts,
    data.transactions,
    data.transfers,
    data.goals,
    rates,
    base.code,
    monthKey,
    t,
  ]);

  const walletIndex = Math.max(
    0,
    walletPages.findIndex((page) => page.id === accountFilter),
  );

  const goToWalletPage = (index: number) => {
    const page = walletPages[index];
    if (!page) return;
    pagerRef.current?.scrollTo({ x: index * cardWidth, animated: true });
    if (page.id !== accountFilter) onChangeAccountFilter(page.id);
  };

  useEffect(() => {
    const index = walletPages.findIndex((page) => page.id === accountFilter);
    if (index >= 0) {
      pagerRef.current?.scrollTo({ x: index * cardWidth, animated: false });
    } else if (accountFilter !== 'all') {
      onChangeAccountFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountFilter, cardWidth, walletPages.length]);

  const todayExpenses = useMemo(
    () => data.transactions.filter((t) => t.type === 'expense' && t.date === todayISO()),
    [data.transactions],
  );
  const showReminder = data.settings.reminder.enabled && todayExpenses.length === 0;

  const isCurrent = monthKey === currentMonthKey();

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
      <View style={[styles.content, { maxWidth: CONTENT_MAX_WIDTH }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              {isCurrent ? t('home.currentMonth') : monthTitle(monthKey)}
            </Text>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
              {t('home.title')}
            </Text>
          </View>
          <Pressable
            onPress={onOpenBudgets}
            hitSlop={8}
            style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.6 }]}
          >
            <Icon name="bell" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.monthRow}>
          <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.accountScroll}
          contentContainerStyle={styles.accountChips}
        >
          <Chip
            label={t('accounts.allAccounts')}
            active={accountFilter === 'all'}
            onPress={() => onChangeAccountFilter('all')}
          />
          {data.accounts
            .filter((account) => !account.archived)
            .map((account) => (
              <Chip
                key={account.id}
                label={account.name}
                active={accountFilter === account.id}
                onPress={() => onChangeAccountFilter(account.id)}
              />
            ))}
        </ScrollView>

        <View style={styles.walletWrap}>
          <Svg
            width={cardWidth * 1.15}
            height={200}
            style={[styles.glow, { left: -cardWidth * 0.075 }]}
            pointerEvents="none"
          >
            <Defs>
              <RadialGradient id="walletGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.primary} stopOpacity={0.35} />
                <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width={cardWidth * 1.15} height={200} fill="url(#walletGlow)" />
          </Svg>

          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => {
              const index = Math.max(
                0,
                Math.min(
                  walletPages.length - 1,
                  Math.round(event.nativeEvent.contentOffset.x / cardWidth),
                ),
              );
              const page = walletPages[index];
              if (page && page.id !== accountFilter) onChangeAccountFilter(page.id);
            }}
            style={{ width: cardWidth }}
          >
            {walletPages.map((page) => (
              <View key={page.id} style={{ width: cardWidth }}>
                <Pressable
                  onPress={onOpenAccounts}
                  style={({ pressed }) => [styles.walletPress, pressed && { opacity: 0.97 }]}
                >
                  <GradientCard
                    shadow={false}
                    borderRadius={radius.xl}
                    style={styles.walletOffset}
                  />
                  <GradientCard borderRadius={radius.xl}>
                    <GlassPanel borderRadius={radius.xl} padding={spacing.xl}>
                      <View style={styles.walletTop}>
                        <Text style={styles.walletLabel} numberOfLines={1} ellipsizeMode="tail">
                          {page.label}
                        </Text>
                        <Pressable
                          onPress={() => setCurrencyPickerOpen(true)}
                          style={({ pressed }) => [
                            styles.walletBadge,
                            pressed && { opacity: 0.7 },
                          ]}
                        >
                          <Text style={styles.walletBadgeText}>{display.code}</Text>
                          <Icon name="chevronRight" size={12} color="#FFFFFF" />
                        </Pressable>
                      </View>

                      <Text
                        style={[
                          styles.walletValue,
                          page.balance < 0 && styles.walletValueNegative,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {inDisplay(page.balance)}
                      </Text>

                      <View style={styles.walletStats}>
                        <View style={styles.walletStat}>
                          <Text style={styles.walletStatLabel}>{t('common.income')}</Text>
                          <Text style={styles.walletStatValue}>
                            +{inDisplay(page.income)}
                          </Text>
                        </View>
                        <View style={styles.walletDivider} />
                        <View style={styles.walletStat}>
                          <Text style={styles.walletStatLabel}>{t('common.expense')}</Text>
                          <Text style={styles.walletStatValue}>
                            −{inDisplay(page.expense)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.walletTrack}>
                        <View
                          style={[
                            styles.walletFill,
                            { width: `${Math.max(page.ratio * 100, 2)}%` },
                          ]}
                        />
                      </View>
                      <Text style={styles.walletHint} numberOfLines={1}>
                        {page.income > 0
                          ? t('home.spentPercent', {
                              percent: formatNumber(page.ratio * 100, 0),
                            })
                          : t('home.addIncomeHint')}
                      </Text>
                      {display.code !== base.code ? (
                        <Text style={styles.walletHint} numberOfLines={1}>
                          1 {display.code} ={' '}
                          {formatNumber(displayRate, displayRate < 100 ? 2 : 0)} {base.code}
                        </Text>
                      ) : null}
                    </GlassPanel>
                  </GradientCard>
                </Pressable>
              </View>
            ))}
          </ScrollView>

          {walletPages.length > 1 ? (
            <View style={styles.dots}>
              {walletPages.map((page, index) => (
                <Pressable
                  key={page.id}
                  hitSlop={8}
                  onPress={() => goToWalletPage(index)}
                  accessibilityRole="button"
                >
                  <View
                    style={[styles.dot, index === walletIndex && styles.dotActive]}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          <ActionTile
            icon="arrowDownLeft"
            label={t('home.actionIncome')}
            color={colors.income}
            onPress={() => onAdd('income')}
          />
          <ActionTile
            icon="arrowUpRight"
            label={t('home.actionExpense')}
            color={colors.expense}
            onPress={() => onAdd('expense')}
          />
          <ActionTile
            icon="target"
            label={t('home.actionBudgets')}
            color={colors.text}
            onPress={onOpenBudgets}
          />
        </View>

        {showReminder ? (
          <Pressable
            onPress={() => onAdd('expense')}
            style={({ pressed }) => [styles.reminder, pressed && { opacity: 0.75 }]}
          >
            <View style={styles.reminderIcon}>
              <Icon name="bell" size={17} color={colors.primaryHi} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.reminderTitle}>{t('home.reminderTitle')}</Text>
              <Text style={styles.reminderText}>{t('home.reminderText')}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {budgets.length > 0 ? (
          <>
            <SectionTitle action={t('home.allLink')} onAction={onOpenBudgets}>
              {t('home.budgets')}
            </SectionTitle>
            <View style={styles.card}>
              {budgets.map((item, index) => {
                const category = categoryOf(data.categories, item.categoryId);
                const ratio = Math.min(item.ratio, 1);
                return (
                  <View key={item.categoryId} style={index > 0 ? styles.budgetSpaced : undefined}>
                    <View style={styles.budgetTop}>
                      <Icon
              name={normalizeIcon(category?.icon, undefined, 'tag')}
              size={16}
              color={category?.color ?? colors.textDim}
            />
                      <Text style={styles.budgetName} numberOfLines={1}>
                        {categoryName(category)}
                      </Text>
                      <Text
                        style={[
                          styles.budgetLeft,
                          { color: item.over ? colors.expense : colors.textDim },
                        ]}
                      >
                        {item.over
                          ? `+${formatMoney(item.spent - item.limit, base)}`
                          : `${formatMoney(item.remaining, base)}`}
                      </Text>
                    </View>
                    <View style={styles.budgetTrack}>
                      <View
                        style={[
                          styles.budgetFill,
                          {
                            width: `${Math.max(ratio * 100, 2)}%`,
                            backgroundColor: item.over
                              ? colors.expense
                              : item.warning
                                ? colors.warning
                                : colors.primary,
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.budgetMeta}>
                      {t('home.of', {
                        spent: formatMoney(item.spent, base),
                        limit: formatMoney(item.limit, base),
                      })}
                    </Text>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        <SectionTitle action={t('home.allLink')} onAction={onOpenGoals}>
          {t('home.goals')}
        </SectionTitle>
        <Pressable
          onPress={onOpenGoals}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
        >
          {goalsInfo.totalCount === 0 ? (
            <View style={styles.goalsEmptyRow}>
              <Icon name="target" size={22} color={colors.textDim} />
              <View style={{ flex: 1 }}>
                <Text style={styles.goalsEmptyTitle}>{t('home.goalsEmptyTitle')}</Text>
                <Text style={styles.goalsEmptyText}>{t('home.goalsEmptyText')}</Text>
              </View>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </View>
          ) : (
            <View style={styles.goalsCardBody}>
              <View style={styles.budgetTop}>
                <Text style={styles.budgetName}>
                  {t('goals.summaryOf', {
                    saved: inDisplay(goalsInfo.totalSavedBase),
                    target: inDisplay(goalsInfo.totalTargetBase),
                  })}
                </Text>
                <Text style={styles.goalsPercent}>
                  {formatNumber(goalsInfo.progress * 100, 0)}%
                </Text>
              </View>
              <View style={styles.budgetTrack}>
                <View
                  style={[
                    styles.budgetFill,
                    {
                      width: `${goalsInfo.totalSavedBase > 0 ? Math.max(goalsInfo.progress * 100, 2) : 0}%`,
                      backgroundColor:
                        goalsInfo.progress >= 1 ? colors.income : colors.primary,
                    },
                  ]}
                />
              </View>
              {goalsInfo.featured ? (
                <View style={styles.featuredGoalRow}>
                  <Icon
                    name={normalizeIcon(
                      goalsInfo.featured.goal.icon,
                      goalsInfo.featured.goal.emoji,
                      'target',
                    )}
                    size={14}
                    color={colors.text}
                  />
                  <Text style={styles.featuredName} numberOfLines={1}>
                    {t('home.goalsNearest', { name: goalsInfo.featured.goal.name })}
                  </Text>
                  <Text style={styles.featuredAmount}>
                    {goalsInfo.featured.reached
                      ? t('goals.reachedBadge')
                      : formatMoney(
                          goalsInfo.featured.saved,
                          currencyByCode(data.settings, goalsInfo.featured.goal.currency),
                        )}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </Pressable>

        {workInfo.days > 0 ? (
          <>
            <SectionTitle action={t('home.allLink')} onAction={onOpenWork}>
              {t('work.title')}
            </SectionTitle>
            <Pressable
              onPress={onOpenWork}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.subRow}>
                <Icon name="briefcase" size={18} color={colors.textDim} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.subName}>{t('work.totalIncome')}</Text>
                  <Text style={styles.subMeta} numberOfLines={1}>
                    {formatNumber(workInfo.hours, 1)} ч · {t('work.perHour')}:{' '}
                    {formatMoney(workInfo.grossPerHour, base)}
                  </Text>
                </View>
                <Text style={styles.subAmount} numberOfLines={1}>
                  {formatMoney(workInfo.income, base)}
                </Text>
              </View>
            </Pressable>
          </>
        ) : null}

        {subscriptionsInfo.upcoming.length > 0 ? (
          <>
            <SectionTitle action={t('home.allLink')} onAction={onOpenSubscriptions}>
              {t('subscriptions.upcomingTitle')}
            </SectionTitle>
            <Pressable
              onPress={onOpenSubscriptions}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            >
              {subscriptionsInfo.upcoming.slice(0, 2).map((item) => (
                <View key={item.subscription.id} style={styles.subRow}>
                  <Icon
                    name={normalizeIcon(item.subscription.icon, undefined, 'package')}
                    size={18}
                    color={colors.textDim}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subName} numberOfLines={1}>
                      {item.subscription.name}
                    </Text>
                    <Text style={styles.subMeta} numberOfLines={1}>
                      {formatDateShort(item.date)} ·{' '}
                      {item.daysLeft === 0
                        ? t('subscriptions.today')
                        : t('subscriptions.inDays', { days: item.daysLeft })}
                    </Text>
                  </View>
                  <Text style={styles.subAmount} numberOfLines={1}>
                    {formatMoney(
                      item.subscription.amount,
                      data.settings.currencies.find(
                        (c) => c.code === item.subscription.currency,
                      ),
                    )}
                  </Text>
                </View>
              ))}
            </Pressable>
          </>
        ) : null}

        {debtsInfo.owedToMeCount + debtsInfo.iOweCount > 0 ? (
          <>
            <SectionTitle action={t('home.allLink')} onAction={onOpenDebts}>
              {t('debts.title')}
            </SectionTitle>
            <Pressable
              onPress={onOpenDebts}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.debtsRow}>
                <View style={styles.debtsItem}>
                  <Text style={styles.debtsLabel}>{t('debts.owedToMe')}</Text>
                  <Text
                    style={styles.debtsValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {inDisplay(debtsInfo.owedToMeBase)}
                  </Text>
                </View>
                <View style={styles.debtsSep} />
                <View style={styles.debtsItem}>
                  <Text style={styles.debtsLabel}>{t('debts.iOwe')}</Text>
                  <Text
                    style={[styles.debtsValue, { color: colors.expense }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {inDisplay(debtsInfo.iOweBase)}
                  </Text>
                </View>
              </View>
            </Pressable>
          </>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>{t('home.operations')}</Text>
          <Pressable onPress={onOpenAll} hitSlop={8}>
            <Text style={styles.listLink}>{t('home.allLink')}</Text>
          </Pressable>
        </View>

        {recent.length === 0 ? (
          <View style={styles.card}>
            <EmptyState
              icon="🧾"
              title={t('home.emptyTitle')}
              text={t('home.emptyText')}
            />
          </View>
        ) : (
          <View style={styles.card}>
            {recent.map((tx, i) => (
              <View key={tx.id}>
                <TxRow
                  tx={tx}
                  categories={data.categories}
                  settings={data.settings}
                  onPress={() => onOpenTx(tx)}
                />
                {i < recent.length - 1 ? <View style={styles.rowDivider} /> : null}
              </View>
            ))}
          </View>
        )}

        <View style={{ height: spacing.xxl }} />
      </View>
      </ScrollView>

      <CurrencyPickerModal
        visible={currencyPickerOpen}
        currencies={data.settings.currencies}
        baseCode={base.code}
        selected={display.code}
        onClose={() => setCurrencyPickerOpen(false)}
        onSelect={(code) => updateSettings({ displayCurrency: code })}
      />
    </View>
  );
}

function ActionTile({
  icon,
  label,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionTile, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.actionIcon}>
        <Icon name={icon} size={19} color={color} />
      </View>
      <Text style={styles.actionLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1 },
  scrollContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  content: { width: '100%', alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  greeting: { color: colors.textMuted, fontSize: 12, fontWeight: '500' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  monthRow: { marginBottom: spacing.lg },
  accountScroll: { flexGrow: 0, marginTop: -spacing.sm, marginBottom: spacing.md },
  accountChips: { alignItems: 'center', gap: spacing.sm },
  walletWrap: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
    position: 'relative',
  },
  glow: {
    position: 'absolute',
    top: -26,
  },
  walletPress: { position: 'relative' },
  walletOffset: {
    position: 'absolute',
    top: -10,
    left: 12,
    right: -10,
    bottom: 8,
    transform: [{ rotate: '-5deg' }],
    opacity: 0.9,
  },
  walletTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  walletLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 13, flex: 1 },
  walletBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  walletBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  walletValue: {
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '600',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  walletValueNegative: { color: '#FFB4B4' },
  walletStats: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg },
  walletStat: { flex: 1 },
  walletStatLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 11 },
  walletStatValue: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', marginTop: 3 },
  walletDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginHorizontal: spacing.md,
  },
  walletTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  walletFill: { height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
  walletHint: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 6 },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderSoft,
  },
  dotActive: { backgroundColor: colors.primary, width: 16 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  actionTile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { color: colors.text, fontSize: 12, fontWeight: '600' },
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  reminderIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  reminderText: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 14,
    elevation: 3,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.md,
    paddingHorizontal: 2,
  },
  listTitle: { color: colors.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  listLink: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSoft,
    marginLeft: 52,
  },
  budgetSpaced: { marginTop: spacing.lg },
  budgetTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  budgetEmoji: { fontSize: 14 },
  budgetName: { color: colors.text, fontSize: 13, fontWeight: '600', flex: 1 },
  budgetLeft: { fontSize: 12, fontWeight: '600' },
  budgetTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    marginTop: 7,
  },
  budgetFill: { height: 5, borderRadius: 3 },
  budgetMeta: { color: colors.textMuted, fontSize: 11, marginTop: 5, marginBottom: spacing.sm },
  goalsEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  goalsEmptyEmoji: { fontSize: 22 },
  goalsEmptyTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  goalsEmptyText: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  goalsCardBody: { paddingBottom: spacing.sm },
  goalsPercent: { color: colors.primaryHi, fontSize: 13, fontWeight: '700' },
  debtsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs },
  debtsItem: { flex: 1, alignItems: 'center', gap: 4 },
  debtsSep: { width: 1, height: 34, backgroundColor: colors.borderSoft },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  subIcon: { fontSize: 18 },
  subName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  subMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  subAmount: { color: colors.text, fontSize: 14, fontWeight: '700', maxWidth: 120 },
  debtsLabel: { color: colors.textMuted, fontSize: 12 },
  debtsValue: { color: colors.income, fontSize: 17, fontWeight: '700' },
  featuredGoalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  featuredEmoji: { fontSize: 14 },
  featuredName: { color: colors.textDim, fontSize: 12, flex: 1 },
  featuredAmount: { color: colors.text, fontSize: 12, fontWeight: '700' },
}));
