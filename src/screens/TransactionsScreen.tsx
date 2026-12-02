import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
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

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('transactions.title')}</Text>
        <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
      </View>

      <View style={styles.searchRow}>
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

      <View style={styles.filtersRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filtersScroll}
          contentContainerStyle={styles.filters}
        >
          <Chip label={t('common.all')} active={filter === 'all'} onPress={() => setFilter('all')} />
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
            onPress={() => setAllTime((v) => !v)}
          />
        </ScrollView>
        <Text style={styles.count}>{filtered.length}</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catScrollWrap}
        contentContainerStyle={styles.catScroll}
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
              label={`${account.emoji} ${account.name}`}
              active={accountFilter === account.id}
              onPress={() => onChangeAccountFilter(account.id)}
            />
          ))}
      </ScrollView>

      {availableCategories.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.catScrollWrap}
          contentContainerStyle={styles.catScroll}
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
                label={`${category.icon} ${category.name}`}
                active={categoryId === category.id}
                color={category.color}
                onPress={() =>
                  setCategoryId(categoryId === category.id ? null : category.id)
                }
              />
            ) : null,
          )}
        </ScrollView>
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
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingRight: spacing.lg,
  },
  filtersScroll: { flexGrow: 0 },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  count: { color: colors.textMuted, fontSize: 12, minWidth: 26, textAlign: 'right' },
  catScrollWrap: { flexGrow: 0 },
  catScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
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
