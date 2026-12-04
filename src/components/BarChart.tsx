import { themedStyles } from '../theme';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { monthShortTitle } from '../lib/date';
import { formatCompact } from '../lib/money';
import type { MonthPoint } from '../lib/selectors';
import { colors, radius, spacing } from '../theme';
import { FadeInView } from './FadeIn';

export function BarChart({
  points,
  height = 150,
  showIncome = true,
}: {
  points: MonthPoint[];
  height?: number;
  showIncome?: boolean;
}) {
  const max = Math.max(
    1,
    ...points.map((p) => Math.max(p.income, p.expense)),
  );

  return (
    <FadeInView offset={6} duration={260}>
      <View style={[styles.chart, { height }]}>
        {points.map((p) => {
          const incomeH = Math.max(2, (p.income / max) * (height - 26));
          const expenseH = Math.max(2, (p.expense / max) * (height - 26));
          return (
            <View key={p.key} style={styles.col}>
              <View style={styles.bars}>
                {showIncome ? (
                  <View
                    style={[
                      styles.bar,
                      { height: incomeH, backgroundColor: colors.income },
                    ]}
                  />
                ) : null}
                <View
                  style={[
                    styles.bar,
                    { height: expenseH, backgroundColor: colors.expense },
                  ]}
                />
              </View>
              <Text style={styles.colLabel} numberOfLines={1}>
                {monthShortTitle(p.key)}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.income }]} />
          <Text style={styles.legendText}>Доходы</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.expense }]} />
          <Text style={styles.legendText}>Расходы</Text>
        </View>
        <Text style={styles.scale}>макс. {formatCompact(max)}</Text>
      </View>
    </FadeInView>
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
  bar: { width: 9, borderRadius: radius.sm / 2, minHeight: 2 },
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
  legendText: { color: colors.textDim, fontSize: 12 },
  scale: { color: colors.textMuted, fontSize: 11, marginLeft: 'auto' },
}));
