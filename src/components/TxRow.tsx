import { themedStyles } from '../theme';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { baseCurrencyOf, categoryOf } from '../lib/selectors';
import { formatDateShort } from '../lib/date';
import { formatMoney } from '../lib/money';
import type { Category, Settings, Transaction } from '../types';
import { colors, radius, spacing } from '../theme';

const FALLBACK_COLOR = colors.textMuted;

export function CategoryAvatar({
  category,
  size = 42,
}: {
  category?: Category;
  size?: number;
}) {
  const color = category?.color ?? FALLBACK_COLOR;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2.4,
        backgroundColor: `${color}22`,
        borderWidth: 1,
        borderColor: `${color}55`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.45 }}>{category?.icon ?? '🏷️'}</Text>
    </View>
  );
}

export function TxRow({
  tx,
  categories,
  settings,
  onPress,
  showDate = false,
}: {
  tx: Transaction;
  categories: Category[];
  settings: Settings;
  onPress?: () => void;
  showDate?: boolean;
}) {
  const category = categoryOf(categories, tx.categoryId);
  const base = baseCurrencyOf(settings);
  const income = tx.type === 'income';
  const inBase = tx.amount * (tx.rate > 0 ? tx.rate : 1);
  const foreign = tx.currency !== base.code;
  const subtitle =
    tx.note.trim().length > 0
      ? tx.note
      : foreign
        ? `${formatMoney(tx.amount, { symbol: symbolOf(settings, tx.currency) })} по курсу ${tx.rate}`
        : formatDateShort(tx.date);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
    >
      <CategoryAvatar category={category} />
      <View style={styles.middle}>
        <Text style={styles.title} numberOfLines={1}>
          {category?.name ?? 'Без категории'}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.amount, { color: income ? colors.income : colors.text }]}>
          {income ? '+' : '−'}
          {formatMoney(inBase, base)}
        </Text>
        {foreign ? (
          <Text style={styles.foreign} numberOfLines={1}>
            {formatMoney(tx.amount, { symbol: symbolOf(settings, tx.currency) })}
          </Text>
        ) : null}
        {showDate ? <Text style={styles.foreign}>{tx.date.slice(8)}.{tx.date.slice(5, 7)}</Text> : null}
      </View>
    </Pressable>
  );
}

function symbolOf(settings: Settings, code: string): string {
  return settings.currencies.find((c) => c.code === code)?.symbol ?? code;
}

const styles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  middle: { flex: 1, gap: 3 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  subtitle: { color: colors.textMuted, fontSize: 12 },
  right: { alignItems: 'flex-end', gap: 2, maxWidth: 150 },
  amount: { fontSize: 15, fontWeight: '700' },
  foreign: { color: colors.textMuted, fontSize: 11 },
}));
