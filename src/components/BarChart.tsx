import { themedStyles } from '../theme';
import React from 'react';
import { Text, View } from 'react-native';

import { monthShortTitle } from '../lib/date';
import { formatCompact } from '../lib/money';
import { useT } from '../i18n';
import { withAlpha } from '../lib/accent';
import type { MonthPoint } from '../lib/selectors';
import { colors, spacing } from '../theme';

/** Столбчатый график за 6 месяцев: скруглённые столбцы цвета акцента, без сетки. */
export function BarChart({
  points,
  height = 150,
  showIncome = true,
}: {
  points: MonthPoint[];
  height?: number;
  showIncome?: boolean;
}) {
  const { t } = useT();
  const max = Math.max(1, ...points.map((point) => Math.max(point.income, point.expense)));
  const available = height - 26;
  const expenseColor = colors.primary;
  const incomeColor = withAlpha(colors.primary, 0.35);

  return (
    <View>
      <View style={[styles.chart, { height }]}>
        {points.map((point) => {
          const incomeH = Math.max(2, (point.income / max) * available);
          const expenseH = Math.max(2, (point.expense / max) * available);
          return (
            <View key={point.key} style={styles.col}>
              <View style={styles.bars}>
                {showIncome ? (
                  <View
                    style={[
                      styles.bar,
                      { height: incomeH, backgroundColor: incomeColor },
                    ]}
                  />
                ) : null}
                <View
                  style={[styles.bar, { height: expenseH, backgroundColor: expenseColor }]}
                />
              </View>
              <Text style={styles.colLabel} numberOfLines={1}>
                {monthShortTitle(point.key)}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: incomeColor }]} />
          <Text style={styles.legendText}>{t('common.income')}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: expenseColor }]} />
          <Text style={styles.legendText}>{t('common.expense')}</Text>
        </View>
        <Text style={styles.scale}>
          {t('stats.maxShort')} {formatCompact(max)}
        </Text>
      </View>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, flex: 1 },
  bar: { width: 10, borderRadius: 6, minHeight: 2 },
  colLabel: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 6,
    textAlign: 'center',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: colors.textMuted, fontSize: 11 },
  scale: { color: colors.textMuted, fontSize: 11, marginLeft: 'auto' },
}));
