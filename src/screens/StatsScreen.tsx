import { themedStyles } from '../theme';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { BarChart } from '../components/BarChart';
import { DonutChart } from '../components/DonutChart';
import { Icon } from '../components/Icon';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { CategoryAvatar, TxRow } from '../components/TxRow';
import { Button, EmptyState, SectionTitle, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { addMonthsKey, formatDateLong, lastMonthKeys, todayISO, weekdayMinis } from '../lib/date';
import { buildMonthGrid } from '../lib/calendarGrid';
import { buildDonutSegments } from '../lib/chart';
import { withAlpha } from '../lib/accent';
import { formatCompact, formatMoney, formatNumber } from '../lib/money';
import {
  baseCurrencyOf,
  byCategory,
  categoryOf,
  filterByMonth,
  monthlySeries,
  totalsOf,
} from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { Transaction, TxType } from '../types';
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
  const [mode, setMode] = useState<'charts' | 'calendar'>('charts');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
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

  const accountFilter = data.settings.accountFilter ?? 'all';
  const calendarGrid = useMemo(
    () => buildMonthGrid(monthKey, data.transactions, todayISO(), accountFilter),
    [monthKey, data.transactions, accountFilter],
  );

  const dayTransactions = useMemo(() => {
    if (!selectedDay) return [] as Transaction[];
    return data.transactions
      .filter(
        (tx) =>
          tx.date === selectedDay &&
          (accountFilter === 'all' || (tx.accountId ?? 'main') === accountFilter),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [selectedDay, data.transactions, accountFilter]);

  const chartData = useMemo(
    () =>
      slices.map((slice) => ({
        id: slice.categoryId,
        value: slice.total,
        color: categoryOf(data.categories, slice.categoryId)?.color ?? colors.textMuted,
      })),
    [slices, data.categories],
  );

  const chartSegments = useMemo(
    () => buildDonutSegments(chartData, { gapDeg: 3 }),
    [chartData],
  );

  const selectedSegment = useMemo(
    () => chartSegments.find((segment) => segment.id === selectedCategory) ?? null,
    [chartSegments, selectedCategory],
  );

  useEffect(() => {
    setSelectedCategory(null);
  }, [type, monthKey]);

  const totalForType = type === 'expense' ? totals.expense : totals.income;
  const hasData = totalForType > 0;

  const delta =
    prevTotals.expense > 0 && totals.expense > 0
      ? (totals.expense - prevTotals.expense) / prevTotals.expense
      : null;

  if (mode === 'calendar') {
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
            value={mode}
            onChange={(key) => setMode(key as 'charts' | 'calendar')}
            options={[
              { key: 'charts', label: t('statsExtra.modeCharts') },
              { key: 'calendar', label: t('statsExtra.modeCalendar') },
            ]}
          />

          <View style={styles.calSummary}>
            <View style={styles.calSummaryItem}>
              <Text style={styles.calSummaryLabel}>{t('statsExtra.calendarTotal')}</Text>
              <Text style={styles.calSummaryValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(calendarGrid.totalExpense, base)}
              </Text>
            </View>
            <View style={styles.calSummaryItem}>
              <Text style={styles.calSummaryLabel}>{t('statsExtra.calendarAvg')}</Text>
              <Text style={styles.calSummaryValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(calendarGrid.averagePerDay, base)}
              </Text>
            </View>
          </View>

          {calendarGrid.topDay ? (
            <Text style={styles.calTopLabel} numberOfLines={1}>
              {t('statsExtra.calendarTop')}: {formatDateLong(calendarGrid.topDay.iso)} ·{' '}
              {formatMoney(calendarGrid.topDay.expense, base)}
            </Text>
          ) : null}

          <View style={styles.weekRow}>
            {weekdayMinis().map((day) => (
              <Text key={day} style={styles.weekday}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.calendar}>
            {calendarGrid.weeks.map((week, weekIndex) => (
              <View key={weekIndex} style={styles.week}>
                {week.map((cell, cellIndex) => {
                  if (!cell.iso) {
                    return <View key={cellIndex} style={styles.dayCell} />;
                  }
                  const filled = cell.expense > 0;
                  return (
                    <Pressable
                      key={cell.iso}
                      onPress={() => setSelectedDay(cell.iso)}
                      style={[
                        styles.dayCell,
                        {
                          backgroundColor: filled
                            ? withAlpha(colors.primary, 0.12 + 0.5 * cell.intensity)
                            : colors.surfaceAlt,
                        },
                        cell.isToday && styles.dayCellToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumber,
                          cell.isToday && { color: colors.primaryHi, fontWeight: '700' },
                        ]}
                      >
                        {Number(cell.iso.slice(8, 10))}
                      </Text>
                      {filled ? (
                        <Text style={styles.dayAmount} numberOfLines={1} adjustsFontSizeToFit>
                          {formatCompact(cell.expense)}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>

        <Modal
          visible={selectedDay !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedDay(null)}
          statusBarTranslucent
        >
          <Pressable style={styles.dayBackdrop} onPress={() => setSelectedDay(null)}>
            <Pressable style={styles.daySheet} onPress={(e) => e.stopPropagation()}>
              <View style={styles.dayHandle} />
              <Text style={styles.dayTitle}>
                {selectedDay ? formatDateLong(selectedDay) : ''}
              </Text>
              {dayTransactions.length === 0 ? (
                <EmptyState icon="🗓" title={t('statsExtra.dayEmpty')} />
              ) : (
                dayTransactions.map((tx) => (
                  <TxRow
                    key={tx.id}
                    tx={tx}
                    categories={data.categories}
                    settings={data.settings}
                  />
                ))
              )}
            </Pressable>
          </Pressable>
        </Modal>
      </View>
    );
  }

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
          value={mode}
          onChange={(key) => setMode(key as 'charts' | 'calendar')}
          options={[
            { key: 'charts', label: t('statsExtra.modeCharts') },
            { key: 'calendar', label: t('statsExtra.modeCalendar') },
          ]}
        />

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
            data={chartData}
            size={donutSize}
            selectedId={selectedCategory}
            onSelect={setSelectedCategory}
          >
            {selectedSegment ? (
              <>
                <Text style={styles.heroLabel} numberOfLines={1}>
                  {selectedSegment.isOther
                    ? t('stats.other')
                    : categoryName(categoryOf(data.categories, selectedSegment.id))}
                </Text>
                <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(selectedSegment.value, base)}
                </Text>
                <Text style={styles.heroSub}>
                  {formatNumber(selectedSegment.percent, 0)}%
                </Text>
              </>
            ) : hasData ? (
              <>
                <Text style={styles.heroLabel}>
                  {type === 'expense' ? t('stats.monthExpenses') : t('stats.monthIncome')}
                </Text>
                <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMoney(totalForType, base)}
                </Text>
                <Text style={styles.heroSub}>
                  {chartSegments.length}{' '}
                  {p('plural.categories', chartSegments.length)}
                </Text>
              </>
            ) : (
              <Text style={styles.heroLabel}>{t('stats.emptyTitle')}</Text>
            )}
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
              {chartSegments.map((segment, i) => {
                const cat = segment.isOther
                  ? undefined
                  : categoryOf(data.categories, segment.id);
                const tint = segment.isOther
                  ? colors.textMuted
                  : (cat?.color ?? colors.textMuted);
                const selected = segment.id === selectedCategory;
                return (
                  <View key={segment.id}>
                    <Pressable
                      onPress={() =>
                        setSelectedCategory(
                          segment.id === selectedCategory ? null : segment.id,
                        )
                      }
                      style={({ pressed }) => [
                        styles.catRow,
                        selected && styles.catRowActive,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      {segment.isOther ? (
                        <View
                          style={[
                            styles.otherAvatar,
                            { backgroundColor: withAlpha(colors.textMuted, 0.14) },
                          ]}
                        >
                          <Icon name="tag" size={18} color={colors.textMuted} />
                        </View>
                      ) : (
                        <CategoryAvatar category={cat} size={38} />
                      )}
                      <View style={styles.catMiddle}>
                        <View style={styles.catTitleRow}>
                          <Text style={styles.catName} numberOfLines={1}>
                            {segment.isOther ? t('stats.other') : categoryName(cat)}
                          </Text>
                          <Text style={styles.catAmount} numberOfLines={1}>
                            {formatMoney(segment.value, base)}
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${Math.max(segment.percent, 3)}%`,
                                backgroundColor: tint,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.catMeta}>
                          {formatNumber(segment.percent, 0)}%
                        </Text>
                      </View>
                    </Pressable>
                    {i < chartSegments.length - 1 ? (
                      <View style={styles.divider} />
                    ) : null}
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
  calSummary: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  calSummaryItem: { flex: 1 },
  calSummaryLabel: { color: colors.textMuted, fontSize: 11 },
  calSummaryValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 4,
  },
  calTopLabel: { color: colors.textDim, fontSize: 12, marginTop: spacing.sm },
  weekRow: { flexDirection: 'row', marginTop: spacing.lg, marginBottom: spacing.xs },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  calendar: { marginTop: spacing.xs },
  week: { flexDirection: 'row' },
  dayCell: {
    width: `${100 / 7}%`,
    height: 54,
    borderRadius: radius.sm,
    margin: 1,
    padding: 4,
    justifyContent: 'space-between',
  },
  dayCellToday: { borderWidth: 1.5, borderColor: colors.primary },
  dayNumber: { color: colors.text, fontSize: 12 },
  dayAmount: { color: colors.textDim, fontSize: 9 },
  dayBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  daySheet: {
    maxHeight: '75%',
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  dayHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  dayTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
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
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radius.md,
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
  catRowActive: { backgroundColor: colors.primarySoft },
  otherAvatar: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
