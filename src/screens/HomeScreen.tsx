import { themedStyles } from '../theme';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MonthSwitcher } from '../components/MonthSwitcher';
import { TxRow } from '../components/TxRow';
import { EmptyState, SectionTitle } from '../components/ui';
import { budgetProgress } from '../lib/budgets';
import { currentMonthKey, monthTitle, todayISO } from '../lib/date';
import { formatMoney, formatNumber } from '../lib/money';
import {
  baseCurrencyOf,
  categoryOf,
  filterByMonth,
  sortByDateDesc,
  totalsOf,
} from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { Transaction, TxType } from '../types';
import { colors, radius, spacing } from '../theme';

export function HomeScreen({
  monthKey,
  onChangeMonth,
  onAdd,
  onOpenTx,
  onOpenAll,
  onOpenBudgets,
}: {
  monthKey: string;
  onChangeMonth: (key: string) => void;
  onAdd: (type: TxType) => void;
  onOpenTx: (tx: Transaction) => void;
  onOpenAll: () => void;
  onOpenBudgets: () => void;
}) {
  const { data } = useApp();
  const base = baseCurrencyOf(data.settings);

  const monthTxs = useMemo(
    () => filterByMonth(data.transactions, monthKey),
    [data.transactions, monthKey],
  );
  const monthTotals = useMemo(() => totalsOf(monthTxs), [monthTxs]);
  const allTotals = useMemo(() => totalsOf(data.transactions), [data.transactions]);
  const recent = useMemo(
    () => sortByDateDesc(data.transactions).slice(0, 6),
    [data.transactions],
  );

  const budgets = useMemo(
    () =>
      budgetProgress(data.transactions, data.budgets, monthKey, data.categories).slice(0, 3),
    [data.transactions, data.budgets, data.categories, monthKey],
  );

  const todayExpenses = useMemo(
    () =>
      data.transactions.filter((t) => t.type === 'expense' && t.date === todayISO()),
    [data.transactions],
  );
  const showReminder = data.settings.reminder.enabled && todayExpenses.length === 0;

  const isCurrent = monthKey === currentMonthKey();

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <View>
          <Text style={styles.hello}>Мои финансы</Text>
          <Text style={styles.hint}>
            {isCurrent ? 'Текущий месяц' : monthTitle(monthKey)}
          </Text>
        </View>
        <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
      </View>

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Общий баланс</Text>
        <Text style={[styles.balanceValue, allTotals.balance < 0 && { color: colors.expense }]}>
          {formatMoney(allTotals.balance, base)}
        </Text>

        <View style={styles.balanceSplit}>
          <View style={styles.splitItem}>
            <View style={[styles.dot, { backgroundColor: colors.income }]} />
            <View>
              <Text style={styles.splitLabel}>Доходы</Text>
              <Text style={[styles.splitValue, { color: colors.income }]}>
                {formatMoney(monthTotals.income, base)}
              </Text>
            </View>
          </View>
          <View style={styles.vLine} />
          <View style={styles.splitItem}>
            <View style={[styles.dot, { backgroundColor: colors.expense }]} />
            <View>
              <Text style={styles.splitLabel}>Расходы</Text>
              <Text style={[styles.splitValue, { color: colors.expense }]}>
                {formatMoney(monthTotals.expense, base)}
              </Text>
            </View>
          </View>
        </View>

        {monthTotals.income > 0 ? (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(
                    100,
                    (monthTotals.expense / Math.max(monthTotals.income, 1)) * 100,
                  )}%`,
                },
              ]}
            />
          </View>
        ) : null}
        {monthTotals.income > 0 ? (
          <Text style={styles.progressHint}>
            Потрачено {formatNumber((monthTotals.expense / monthTotals.income) * 100, 0)}% от
            дохода месяца
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => onAdd('income')}
          style={({ pressed }) => [
            styles.actionBtn,
            { backgroundColor: colors.incomeSoft, borderColor: `${colors.income}55` },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[styles.actionIcon, { color: colors.income }]}>＋</Text>
          <Text style={[styles.actionText, { color: colors.income }]}>Доход</Text>
        </Pressable>
        <Pressable
          onPress={() => onAdd('expense')}
          style={({ pressed }) => [
            styles.actionBtn,
            { backgroundColor: colors.expenseSoft, borderColor: `${colors.expense}55` },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[styles.actionIcon, { color: colors.expense }]}>−</Text>
          <Text style={[styles.actionText, { color: colors.expense }]}>Расход</Text>
        </Pressable>
      </View>

      {showReminder ? (
        <Pressable
          onPress={() => onAdd('expense')}
          style={({ pressed }) => [styles.reminder, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.reminderIcon}>🔔</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderTitle}>Не забудьте записать траты</Text>
            <Text style={styles.reminderText}>За сегодня расходов пока нет</Text>
          </View>
          <Text style={styles.reminderAction}>Добавить</Text>
        </Pressable>
      ) : null}

      {budgets.length > 0 ? (
        <>
          <SectionTitle action="Все" onAction={onOpenBudgets}>
            Бюджеты
          </SectionTitle>
          <View style={styles.budgetCard}>
            {budgets.map((item, index) => {
              const category = categoryOf(data.categories, item.categoryId);
              const ratio = Math.min(item.ratio, 1);
              return (
                <View
                  key={item.categoryId}
                  style={index > 0 ? styles.budgetRowSpaced : undefined}
                >
                  <View style={styles.budgetTop}>
                    <Text style={styles.budgetIcon}>{category?.icon ?? '🎯'}</Text>
                    <Text style={styles.budgetName} numberOfLines={1}>
                      {category?.name ?? 'Категория'}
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
                              : colors.income,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.budgetMeta}>
                    {formatMoney(item.spent, base)} из {formatMoney(item.limit, base)}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      <SectionTitle action="Все" onAction={onOpenAll}>
        {data.transactions.length > 0 ? 'Последние операции' : 'Операции'}
      </SectionTitle>

      {recent.length === 0 ? (
        <EmptyState
          icon="🧾"
          title="Пока пусто"
          text={'Нажмите «Доход» или «Расход»,\nчтобы добавить первую запись.'}
        />
      ) : (
        <View style={styles.list}>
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
    </ScrollView>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  hello: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  hint: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  balanceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.xl,
  },
  balanceLabel: { color: colors.textDim, fontSize: 13, letterSpacing: 0.4 },
  balanceValue: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.8,
  },
  balanceSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  splitItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  splitLabel: { color: colors.textMuted, fontSize: 12 },
  splitValue: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  vLine: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceAlt,
    marginTop: spacing.lg,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.expense,
  },
  progressHint: { color: colors.textMuted, fontSize: 11, marginTop: 8 },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  actionIcon: { fontSize: 20, fontWeight: '700', marginTop: -1 },
  actionText: { fontSize: 15, fontWeight: '700' },
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: `${colors.primary}55`,
  },
  reminderIcon: { fontSize: 18 },
  reminderTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  reminderText: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  reminderAction: { color: colors.primaryHi, fontSize: 12, fontWeight: '700' },
  budgetCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
  },
  budgetRowSpaced: { marginTop: spacing.lg },
  budgetTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  budgetIcon: { fontSize: 14 },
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
  budgetMeta: { color: colors.textMuted, fontSize: 11, marginTop: 5 },
  list: {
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
