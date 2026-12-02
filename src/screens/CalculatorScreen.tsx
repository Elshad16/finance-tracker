import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

import { useT } from '../i18n';
import {
  evaluateExpression,
  formatCalcResult,
  previewExpression,
} from '../lib/calc';
import { SectionTitle } from '../components/ui';
import { colors, radius, spacing } from '../theme';

interface HistoryItem {
  expr: string;
  result: string;
}

/** История хранится только в памяти процесса (на время сессии). */
let sessionHistory: HistoryItem[] = [];
let sessionExpr = '';

const ROWS: string[][] = [
  ['C', '⌫', '(', ')'],
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  ['0', ',', '%', '+'],
];

const OPERATORS = new Set(['÷', '×', '−', '+', '%', '(', ')']);

export function CalculatorScreen() {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [expr, setExpr] = useState(sessionExpr);
  const [history, setHistory] = useState<HistoryItem[]>(sessionHistory);
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [committed, setCommitted] = useState(false);

  const preview = useMemo(() => previewExpression(expr), [expr]);
  const resultText = !expr.trim()
    ? '0'
    : error
      ? error
      : preview
        ? formatCalcResult(preview.value)
        : '';
  const resultColor = error
    ? colors.expense
    : committed
      ? colors.text
      : colors.textMuted;

  const light = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    } catch {
      /* хаптик не критичен */
    }
  };

  const success = () => {
    try {
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => undefined);
    } catch {
      /* хаптик не критичен */
    }
  };

  const update = (next: string) => {
    sessionExpr = next;
    setExpr(next);
  };

  const press = (key: string) => {
    light();
    setError(null);
    setCommitted(false);
    if (key === 'C') {
      update('');
      return;
    }
    if (key === '⌫') {
      update(expr.slice(0, -1));
      return;
    }
    if (key === '=') {
      const res = evaluateExpression(expr);
      if (!res.ok) {
        setError(
          res.error === 'divisionByZero'
            ? t('calc.divisionByZero')
            : t('calc.syntax'),
        );
        return;
      }
      const valueText = formatCalcResult(res.value);
      sessionHistory = [{ expr, result: valueText }, ...sessionHistory].slice(0, 10);
      setHistory(sessionHistory);
      success();
      update(valueText.replace('.', ','));
      setCommitted(true);
      return;
    }
    update(expr + key);
  };

  const copy = async () => {
    const text = error ? '' : resultText;
    if (!text) return;
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      success();
      setTimeout(() => setCopied(false), 1300);
    } catch {
      /* буфер обмена может быть недоступен */
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.display}>
          <Text
            style={styles.expr}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1.3}
          >
            {expr || '0'}
          </Text>
          <Text
            style={[styles.result, { color: resultColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.4}
            maxFontSizeMultiplier={1.1}
          >
            {resultText}
          </Text>
          <Pressable onPress={copy} hitSlop={8} style={styles.copyBtn}>
            <Text style={styles.copyText}>
              {copied ? t('calc.copied') : t('calc.copy')}
            </Text>
          </Pressable>
        </View>

        <View style={styles.pad}>
          {ROWS.map((row) => (
            <View key={row.join('')} style={styles.row}>
              {row.map((key) => {
                const isOp = OPERATORS.has(key);
                const isClear = key === 'C' || key === '⌫';
                return (
                  <Pressable
                    key={key}
                    onPress={() => press(key)}
                    testID={`calc-${key}`}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.key,
                      isOp && styles.keyOp,
                      isClear && styles.keyClear,
                      pressed && styles.keyPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.keyText,
                        isOp && styles.keyTextOp,
                        isClear && styles.keyTextClear,
                      ]}
                      maxFontSizeMultiplier={1.2}
                    >
                      {key}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Pressable
            onPress={() => press('=')}
            testID="calc-equals"
            accessibilityRole="button"
            style={({ pressed }) => [styles.equals, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.equalsText} maxFontSizeMultiplier={1.2}>
              =
            </Text>
          </Pressable>
        </View>

        {history.length > 0 ? (
          <>
            <SectionTitle>{t('calc.history')}</SectionTitle>
            <View style={styles.historyBox}>
              {history.map((item, index) => (
                <Pressable
                  key={`${item.expr}-${index}`}
                  onPress={() => {
                    update(item.result.replace('.', ','));
                    light();
                  }}
                  style={({ pressed }) => [styles.historyRow, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.historyExpr} numberOfLines={1}>
                    {item.expr}
                  </Text>
                  <Text style={styles.historyResult} numberOfLines={1}>
                    = {item.result}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  display: {
    alignItems: 'flex-end',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
  },
  expr: {
    color: colors.textMuted,
    fontSize: 16,
    textAlign: 'right',
    minHeight: 22,
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  result: {
    color: colors.text,
    fontSize: 46,
    fontWeight: '700',
    letterSpacing: -1,
    textAlign: 'right',
    marginTop: spacing.xs,
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  copyBtn: { marginTop: spacing.sm, paddingVertical: 6 },
  copyText: { color: colors.primaryHi, fontSize: 13, fontWeight: '600' },
  pad: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.surfaceHi },
  keyOp: { backgroundColor: colors.surface },
  keyClear: { backgroundColor: colors.surface },
  keyText: { color: colors.text, fontSize: 24, fontWeight: '500' },
  keyTextOp: { color: colors.primaryHi, fontWeight: '600', fontSize: 22 },
  keyTextClear: { color: colors.textDim, fontSize: 18, fontWeight: '600' },
  equals: {
    minHeight: 58,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  equalsText: { color: colors.onPrimary, fontSize: 26, fontWeight: '700' },
  historyBox: { marginTop: spacing.xs },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  historyExpr: { color: colors.textMuted, fontSize: 13, flex: 1 },
  historyResult: { color: colors.text, fontSize: 14, fontWeight: '600' },
}));
