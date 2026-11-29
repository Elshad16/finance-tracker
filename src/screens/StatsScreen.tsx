import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { BarChart } from '../components/BarChart';
import { DonutChart } from '../components/DonutChart';
import { Icon } from '../components/Icon';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { CategoryAvatar } from '../components/TxRow';
import { EmptyState, SectionTitle, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { addMonthsKey, lastMonthKeys } from '../lib/date';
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
  const { t, p } = useT();
  const [type, setType] = useState<TxType>('expense');
  const base = baseCurrencyOf(data.settings);
  const { width } = useWindowDimensions();
  const donutSize = Math.min(Math.max(width - 140, 180), 240);

  const monthTxs = useMemo(
    () => filterByMonth(data.transactions, monthKey),
    [data.transactions, monthKey],
  );
  const totals = useMemo(() => totalsOf(monthTxs), [monthTxs]);

  const prevTotals = useMemo(
    () => totalsOf(filterByMonth(data.transactions, addMonthsKey(monthKey, -1))),
    [data.transactions, monthKey],
  );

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

  const delta =
    prevTotals.expense > 0 && totals.expense > 0
      ? (totals.expense - prevTotals.expense) / prevTotals.expense
      : null;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          {t('nav.stats')}
        </Text>
        <MonthSwitcher monthKey={monthKey} onChange={onChangeMonth} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Segmented
          value={type}
          onChange={(key) => setType(key as TxType)}
          options={[
            { key: 'expense', label: t('common.expense'), color: colors.expense },
            { key: 'income', label: t('common.income'), color: colors.income },
          ]}
        />

        <View style={styles.heroCard}>
          <DonutChart
            size={donutSize}
            strokeWidth={22}
            segments={slices.map((slice) => ({
              value: slice.total,
              color: categoryOf(data.categories, slice.categoryId)?.color ?? colors.textMuted,
            }))}
          >
            <Text style={styles.heroLabel}>
              {type === 'expense' ? t('stats.monthExpenses') : t('stats.monthIncome')}
            </Text>
            <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(totalForType, base)}
            </Text>
            <Text style={styles.heroSub}>
              {slices.length} {p('plural.categories', slices.length)}
            </Text>
          </DonutChart>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.incomeSoft }]}>
              <Icon name="arrowDownLeft" size={16} color={colors.income} />
            </View>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(totals.income, base)}
            </Text>
            <Text style={styles.summaryLabel}>{t('common.income')}</Text>
          </View>
          <View style={styles.summaryCard}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.expenseSoft }]}>
              <Icon name="arrowUpRight" size={16} color={colors.expense} />
            </View>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(totals.expense, base)}
            </Text>
            <Text style={styles.summaryLabel}>{t('common.expense')}</Text>
          </View>
        </View>

        {delta !== null ? (
          <View
            style={[
              styles.deltaCard,
              { backgroundColor: delta > 0 ? colors.expenseSoft : colors.incomeSoft },
            ]}
          >
            <View style={styles.deltaLeft}>
              <Text
                style={[
                  styles.deltaValue,
                  { color: delta > 0 ? colors.expense : colors.income },
                ]}
              >
                {delta > 0 ? '+' : '−'}
                {formatNumber(Math.abs(delta) * 100, 1)}%
              </Text>
              <Text style={styles.deltaText}>
                {delta > 0 ? t('stats.grew') : t('stats.fell')}
              </Text>
            </View>
            <Icon
              name={delta > 0 ? 'arrowUpRight' : 'arrowDownLeft'}
              size={18}
              color={delta > 0 ? colors.expense : colors.income}
            />
          </View>
        ) : null}

        {hasData ? (
          <>
            <SectionTitle>{t('stats.byCategories')}</SectionTitle>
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
                            {categoryName(cat)}
                          </Text>
                          <Text style={styles.catAmount} numberOfLines={1}>
                            {formatMoney(slice.total, base)}
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${Math.max(slice.share * 100, 3)}%`,
                                backgroundColor: cat?.color ?? colors.textMuted,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.catMeta}>
                          {t('stats.meta', {
                            percent: formatNumber(slice.share * 100, 0),
                            ops: `${slice.count} ${p('plural.operationsShort', slice.count)}`,
                          })}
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
            title={t('stats.emptyTitle')}
            text={t('stats.emptyText')}
          />
        )}

        <SectionTitle>{t('stats.dynamics')}</SectionTitle>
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  heroCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingVertical: spacing.xl,
    marginTop: spacing.lg,
  },
  heroLabel: { color: colors.textMuted, fontSize: 12 },
  heroValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: -0.6,
    maxWidth: '86%',
  },
  heroSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    gap: 4,
  },
  summaryIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  summaryValue: { color: colors.text, fontSize: 16, fontWeight: '800' },
  summaryLabel: { color: colors.textMuted, fontSize: 11 },
  deltaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  deltaLeft: { flex: 1 },
  deltaValue: { fontSize: 16, fontWeight: '800' },
  deltaText: { color: colors.textDim, fontSize: 11, marginTop: 2 },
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
    gap: spacing.sm,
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
