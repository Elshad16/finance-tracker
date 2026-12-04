import { themedStyles } from '../theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { MonthSwitcher } from '../components/MonthSwitcher';
import { Icon } from '../components/Icon';
import { useT } from '../i18n';
import { TxRow } from '../components/TxRow';
import { Chip, EmptyState } from '../components/ui';
import { FadeSwap } from '../components/FadeIn';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { categoryName } from '../i18n/labels';
import { filterByAccount } from '../lib/accounts';
import { formatDayHeader } from '../lib/date';
import { formatMoney, amountMatcher } from '../lib/money';
import {
  baseAmount,
  baseCurrencyOf,
  categoryOf,
  filterByMonth,
  groupByDay,
  totalsOf,
} from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { Transaction } from '../types';
import { colors, radius, spacing } from '../theme';

type Filter = 'all' | 'income' | 'expense';

export function TransactionsScreen({
  monthKey,
  onChangeMonth,
  onOpenTx,
  accountFilter,
  onChangeAccountFilter,
}: {
  monthKey: string;
  onChangeMonth: (key: string) => void;
  onOpenTx: (tx: Transaction) => void;
  accountFilter: string;
  onChangeAccountFilter: (accountId: string) => void;
}) {
  const { data } = useApp();
  const { t } = useT();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [allTime, setAllTime] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const base = baseCurrencyOf(data.settings);

  const monthTxs = useMemo(
    () => filterByMonth(data.transactions, monthKey),
    [data.transactions, monthKey],
  );

  const baseList = useMemo(
    () => filterByAccount(allTime ? data.transactions : monthTxs, accountFilter),
    [allTime, data.transactions, monthTxs, accountFilter],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byAmount = amountMatcher(query);
    return baseList.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (categoryId && tx.categoryId !== categoryId) return false;
      if (!q) return true;

      const inBase = baseAmount(tx);
      if (byAmount) return byAmount(inBase);

      const categoryName = categoryOf(data.categories, tx.categoryId)?.name ?? '';
      return (
        tx.note.toLowerCase().includes(q) ||
        categoryName.toLowerCase().includes(q) ||
        tx.date.includes(q)
      );
    });
  }, [baseList, filter, categoryId, query, data.categories]);

  const groups = useMemo(() => groupByDay(filtered), [filtered]);
  const totals = useMemo(() => totalsOf(filtered), [filtered]);

  const availableCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of baseList) {
      counts.set(tx.categoryId, (counts.get(tx.categoryId) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ category: categoryOf(data.categories, id), count }))
      .filter((item) => !!item.category)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [baseList, data.categories]);

  const hasActiveFilters =
    query.trim().length > 0 || categoryId !== null || filter !== 'all' || allTime;

  const resetFilters = () => {
    setFilter('all');
    setCategoryId(null);
    setAllTime(false);
    onChangeAccountFilter('all');
  };

  const activeFilterCount =
    (filter !== 'all' ? 1 : 0) +
    (categoryId ? 1 : 0) +
    (allTime ? 1 : 0) +
    (accountFilter !== 'all' ? 1 : 0);

  const activeFilterLabels: string[] = [];
  if (filter !== 'all') {
    activeFilterLabels.push(filter === 'income' ? t('common.income') : t('common.expense'));
  }
  if (categoryId) {
    activeFilterLabels.push(categoryName(categoryOf(data.categories, categoryId)));
  }
  if (allTime) activeFilterLabels.push(t('transactions.allPeriod'));
  if (accountFilter !== 'all') {
    activeFilterLabels.push(
      data.accounts.find((account) => account.id === accountFilter)?.name ??
        t('accounts.allAccounts'),
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('transactions.title')}</Text>
        <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Icon name="search" size={17} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('transactions.searchPlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            autoCorrect={false}
            returnKeyType="search"
            numberOfLines={1}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityLabel={t('transactions.clearSearch')}
            >
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => setFiltersOpen((value) => !value)}
          accessibilityRole="button"
          accessibilityLabel={t('transactions.filtersTitle')}
          accessibilityState={{ expanded: filtersOpen }}
          style={[
            styles.filterButton,
            (filtersOpen || activeFilterCount > 0) && styles.filterButtonActive,
          ]}
        >
          <Icon
            name="filter"
            size={19}
            color={
              filtersOpen || activeFilterCount > 0 ? colors.primaryHi : colors.textDim
            }
          />
          {activeFilterCount > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <AnimatedPanel visible={filtersOpen}>
        <View style={styles.panel}>
          <View style={styles.panelGroup}>
            <Text style={styles.panelLabel}>{t('transactions.filtersType')}</Text>
            <View style={styles.panelChips}>
              <Chip
                label={t('common.all')}
                active={filter === 'all'}
                onPress={() => setFilter('all')}
              />
              <Chip
                label={t('common.income')}
                active={filter === 'income'}
                color={colors.income}
                onPress={() => setFilter('income')}
              />
              <Chip
                label={t('common.expense')}
                active={filter === 'expense'}
                color={colors.expense}
                onPress={() => setFilter('expense')}
              />
              <Chip
                label={t('transactions.allPeriod')}
                active={allTime}
                onPress={() => setAllTime((value) => !value)}
              />
            </View>
          </View>

          <View style={styles.panelGroup}>
            <Text style={styles.panelLabel}>{t('transactions.filtersAccounts')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.panelScroll}
              contentContainerStyle={styles.panelScrollContent}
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
          </View>

          {availableCategories.length > 0 ? (
            <View style={styles.panelGroup}>
              <Text style={styles.panelLabel}>{t('transactions.filtersCategories')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.panelScroll}
                contentContainerStyle={styles.panelScrollContent}
              >
                <Chip
                  label={t('transactions.allCategories')}
                  active={categoryId === null}
                  onPress={() => setCategoryId(null)}
                />
                {availableCategories.map(({ category }) =>
                  category ? (
                    <Chip
                      key={category.id}
                      label={categoryName(category)}
                      active={categoryId === category.id}
                      color={category.color}
                      onPress={() =>
                        setCategoryId(categoryId === category.id ? null : category.id)
                      }
                    />
                  ) : null,
                )}
              </ScrollView>
            </View>
          ) : null}

          {activeFilterCount > 0 ? (
            <Pressable
              onPress={resetFilters}
              style={({ pressed }) => [
                styles.panelReset,
                pressed && { opacity: 0.75 },
              ]}
              accessibilityRole="button"
            >
              <Icon name="close" size={14} color={colors.primaryHi} />
              <Text style={styles.panelResetText}>{t('transactions.clearFilters')}</Text>
            </Pressable>
          ) : null}
        </View>
      </AnimatedPanel>

      {activeFilterCount > 0 && !filtersOpen ? (
        <FadeSwap trigger={[...activeFilterLabels, activeFilterCount].join('|')}>
          <View style={styles.activeFiltersRow}>
            <Icon name="filter" size={13} color={colors.primaryHi} />
            <Text style={styles.activeFiltersText} numberOfLines={1}>
              {activeFilterLabels.join(' · ')}
            </Text>
            <Pressable
              onPress={resetFilters}
              hitSlop={10}
              accessibilityLabel={t('transactions.clearFilters')}
            >
              <Icon name="close" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        </FadeSwap>
      ) : null}


      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            {allTime ? t('transactions.summaryAll') : t('transactions.summaryMonth')}
          </Text>
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryLabel}>{t('common.income')}</Text>
              <Text style={[styles.summaryValue, { color: colors.income }]}>
                {formatMoney(totals.income, base)}
              </Text>
            </View>
            <View>
              <Text style={styles.summaryLabel}>{t('common.expense')}</Text>
              <Text style={[styles.summaryValue, { color: colors.expense }]}>
                {formatMoney(totals.expense, base)}
              </Text>
            </View>
            <View>
              <Text style={styles.summaryLabel}>{t('common.total')}</Text>
              <Text
                style={[
                  styles.summaryValue,
                  { color: totals.balance >= 0 ? colors.text : colors.expense },
                ]}
              >
                {formatMoney(totals.balance, base)}
              </Text>
            </View>
          </View>
        </View>

        {groups.length === 0 ? (
          <EmptyState
            icon={hasActiveFilters ? '🔍' : '🧾'}
            title={
              hasActiveFilters
                ? t('transactions.emptyFiltered')
                : t('transactions.emptyMonth')
            }
            text={
              hasActiveFilters
                ? t('transactions.emptyFilteredText')
                : t('transactions.emptyMonthText')
            }
          />
        ) : (
          groups.map((group) => (
            <View key={group.date} style={styles.group}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupDate}>{formatDayHeader(group.date)}</Text>
                <Text style={styles.groupTotal}>
                  {group.totals.balance >= 0 ? '+' : '−'}
                  {formatMoney(Math.abs(group.totals.balance), base)}
                </Text>
              </View>
              <View style={styles.groupBody}>
                {group.items.map((tx, i) => (
                  <View key={tx.id}>
                    <TxRow
                      tx={tx}
                      categories={data.categories}
                      settings={data.settings}
                      onPress={() => onOpenTx(tx)}
                    />
                    {i < group.items.length - 1 ? (
                      <View style={styles.rowDivider} />
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          ))
        )}
        <View style={{ height: spacing.huge }} />
      </ScrollView>
    </View>
  );
}

function AnimatedPanel({
  visible,
  children,
}: {
  visible: boolean;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const [rendered, setRendered] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      if (reduced) {
        progress.setValue(1);
        return;
      }
      Animated.timing(progress, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      return;
    }
    if (reduced) {
      progress.setValue(0);
      setRendered(false);
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setRendered(false);
    });
  }, [visible, reduced, progress]);

  if (!rendered) return null;

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [-6, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 0,
    minWidth: 0,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    color: colors.onPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  activeFiltersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  activeFiltersText: {
    flex: 1,
    color: colors.primaryHi,
    fontSize: 12,
    fontWeight: '600',
  },
  panel: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    gap: spacing.md,
  },
  panelGroup: { gap: 6 },
  panelLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 2,
  },
  panelChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  panelScroll: { flexGrow: 0 },
  panelScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  panelReset: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 4,
  },
  panelResetText: {
    color: colors.primaryHi,
    fontSize: 12,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  summaryTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  summaryLabel: { color: colors.textMuted, fontSize: 12 },
  summaryValue: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  group: { marginBottom: spacing.lg },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingBottom: spacing.sm,
  },
  groupDate: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  groupTotal: { color: colors.textMuted, fontSize: 12 },
  groupBody: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.lg,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSoft,
    marginLeft: 54,
  },
}));
