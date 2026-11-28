import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { BarChart } from '../components/BarChart';
import { DonutChart } from '../components/DonutChart';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { CategoryAvatar } from '../components/TxRow';
import { EmptyState, SectionTitle, Segmented } from '../components/ui';
import { lastMonthKeys } from '../lib/date';
import { formatMoney, formatNumber } from '../lib/money';
import {
  baseCurrencyOf,
  byCategory,
  categoryOf,
  filterByMonth,
  monthlySeries,
  totalsOf,
} from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { TxType } from '../types';
import { colors, radius, spacing } from '../theme';

export function StatsScreen({
  monthKey,
  onChangeMonth,
}: {
  monthKey: string;
  onChangeMonth: (key: string) => void;
}) {
  const { data } = useApp();
  const [type, setType] = useState<TxType>('expense');
  const base = baseCurrencyOf(data.settings);
  const { width } = useWindowDimensions();
  const donutSize = Math.min(Math.max(width - 140, 180), 240);

  const monthTxs = useMemo(
    () => filterByMonth(data.transactions, monthKey),
    [data.transactions, monthKey],
  );
  const totals = useMemo(() => totalsOf(monthTxs), [monthTxs]);
  const slices = useMemo(
    () => byCategory(monthTxs, type, data.categories),
    [monthTxs, type, data.categories],
  );
  const series = useMemo(
    () => monthlySeries(data.transactions, lastMonthKeys(monthKey, 6)),
    [data.transactions, monthKey],
  );

  const totalForType = type === 'expense' ? totals.expense : totals.income;
  const hasData = totalForType > 0;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Статистика</Text>
        <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Segmented
          value={type}
          onChange={(k) => setType(k as TxType)}
          options={[
            { key: 'expense', label: 'Расходы', color: colors.expense },
            { key: 'income', label: 'Доходы', color: colors.income },
          ]}
        />

        <View style={styles.donutCard}>
          <DonutChart
            size={donutSize}
            strokeWidth={24}
            segments={slices.map((s) => ({
              value: s.total,
              color: categoryOf(data.categories, s.categoryId)?.color ?? colors.textMuted,
            }))}
          >
            <Text style={styles.donutLabel}>
              {type === 'expense' ? 'Расходы' : 'Доходы'}
            </Text>
            <Text style={styles.donutValue}>{formatMoney(totalForType, base)}</Text>
            <Text style={styles.donutSub}>{slices.length} категорий</Text>
          </DonutChart>

          {!hasData ? (
            <Text style={styles.noData}>
              За этот месяц нет {type === 'expense' ? 'расходов' : 'доходов'}.
            </Text>
          ) : null}
        </View>

        {hasData ? (
          <>
            <SectionTitle>По категориям</SectionTitle>
            <View style={styles.catCard}>
              {slices.map((slice, i) => {
                const cat = categoryOf(data.categories, slice.categoryId);
                return (
                  <View key={slice.categoryId}>
                    <View style={styles.catRow}>
                      <CategoryAvatar category={cat} size={38} />
                      <View style={styles.catMiddle}>
                        <View style={styles.catTitleRow}>
                          <Text style={styles.catName} numberOfLines={1}>
                            {cat?.name ?? 'Без категории'}
                          </Text>
                          <Text style={styles.catAmount}>
                            {formatMoney(slice.total, base)}
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${Math.max(slice.share * 100, 2)}%`,
                                backgroundColor: cat?.color ?? colors.textMuted,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.catMeta}>
                          {formatNumber(slice.share * 100, 0)}% · {slice.count} оп.
                        </Text>
                      </View>
                    </View>
                    {i < slices.length - 1 ? <View style={styles.divider} /> : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : (
          <EmptyState
            icon="📊"
            title="Нет данных"
            text="Добавьте операции, и здесь появится\nструктура расходов и доходов."
          />
        )}

        <SectionTitle>Динамика за 6 месяцев</SectionTitle>
        <View style={styles.chartCard}>
          <BarChart points={series} />
        </View>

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
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  donutCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingVertical: spacing.xl,
    marginTop: spacing.lg,
  },
  donutLabel: { color: colors.textMuted, fontSize: 12 },
  donutValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  donutSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  noData: { color: colors.textMuted, fontSize: 13, marginTop: spacing.lg },
  catCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.lg,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  catMiddle: { flex: 1 },
  catTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  catName: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
  catAmount: { color: colors.text, fontSize: 14, fontWeight: '700' },
  barTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  barFill: { height: 5, borderRadius: 3 },
  catMeta: { color: colors.textMuted, fontSize: 11, marginTop: 5 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSoft,
    marginLeft: 50,
  },
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
  },
}));
