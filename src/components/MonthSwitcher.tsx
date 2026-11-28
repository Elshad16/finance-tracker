import { themedStyles } from '../theme';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { addMonthsKey, currentMonthKey, monthTitle } from '../lib/date';
import { colors, radius, spacing } from '../theme';

export function MonthSwitcher({
  monthKey,
  onChange,
}: {
  monthKey: string;
  onChange: (key: string) => void;
}) {
  const isCurrent = monthKey === currentMonthKey();
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => onChange(addMonthsKey(monthKey, -1))}
        hitSlop={10}
        style={({ pressed }) => [styles.arrow, pressed && { opacity: 0.6 }]}
      >
        <Text style={styles.arrowText}>‹</Text>
      </Pressable>
      <Text style={styles.title}>{monthTitle(monthKey)}</Text>
      <Pressable
        onPress={() => onChange(addMonthsKey(monthKey, 1))}
        disabled={isCurrent}
        hitSlop={10}
        style={({ pressed }) => [
          styles.arrow,
          pressed && { opacity: 0.6 },
          isCurrent && { opacity: 0.25 },
        ]}
      >
        <Text style={styles.arrowText}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  arrow: {
    width: 34,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  arrowText: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 26,
    fontWeight: '600',
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
}));
