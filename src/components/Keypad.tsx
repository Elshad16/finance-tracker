import { themedStyles } from '../theme';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '../theme';

const ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  [',', '0', '⌫'],
];

export function Keypad({
  onKey,
  onBackspace,
}: {
  onKey: (key: string) => void;
  onBackspace: () => void;
}) {
  return (
    <View style={styles.wrap}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => (
            <Pressable
              key={key}
              testID={`keypad-${key}`}
              onPress={() => (key === '⌫' ? onBackspace() : onKey(key))}
              style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
            >
              <Text style={[styles.keyText, key === '⌫' && styles.backspace]}>
                {key}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles((colors) => ({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.surfaceHi },
  keyText: { color: colors.text, fontSize: 22, fontWeight: '600' },
  backspace: { fontSize: 20 },
}));
