import { themedStyles } from '../theme';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CurrencyPill, CurrencyPickerModal } from '../components/CurrencyPicker';
import { CalendarModal } from '../components/CalendarModal';
import { Keypad } from '../components/Keypad';
import { CategoryAvatar } from '../components/TxRow';
import { lastUsedAccountId } from '../lib/accounts';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { Button, Segmented } from '../components/ui';
import { formatDayHeader, todayISO } from '../lib/date';
import { evaluateExpression, formatCalcResult } from '../lib/calc';
import { formatNumber, parseAmountInput } from '../lib/money';
import { currencyByCode } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import type { Transaction, TxType } from '../types';
import { colors, font, radius, spacing } from '../theme';

export function AddTransactionSheet({
  visible,
  initial,
  defaultType,
  onClose,
  onDirtyChange,
}: {
  visible: boolean;
  initial?: Transaction | null;
  defaultType: TxType;
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { data, addTransaction, updateTransaction, deleteTransaction } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const [type, setType] = useState<TxType>(defaultType);
  const [amountStr, setAmountStr] = useState('');
  const [currencyCode, setCurrencyCode] = useState(data.settings.baseCurrency);
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState(data.accounts[0]?.id ?? 'main');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [showCurrency, setShowCurrency] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);

  // Системная кнопка «Назад»: сначала закрываем пикер/календарь внутри формы.
  useEffect(() => {
    if (!showCurrency && !showCalendar) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showCalendar) {
        setShowCalendar(false);
        return true;
      }
      if (showCurrency) {
        setShowCurrency(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [showCurrency, showCalendar]);

  // Несохранённый ввод: App спрашивает подтверждение перед закрытием формы.
  useEffect(() => {
    onDirtyChange?.(
      visible && (amountStr.trim().length > 0 || note.trim().length > 0),
    );
  }, [visible, amountStr, note, onDirtyChange]);
  const [noteFocused, setNoteFocused] = useState(false);

  const categories = useMemo(
    () => data.categories.filter((c) => c.type === type),
    [data.categories, type],
  );

  useEffect(() => {
    if (!visible) return;
    if (initial) {
      setType(initial.type);
      setAmountStr(String(initial.amount).replace('.', ','));
      setCurrencyCode(initial.currency);
      setCategoryId(initial.categoryId);
      setAccountId(initial.accountId ?? data.accounts[0]?.id ?? 'main');
      setDate(initial.date);
      setNote(initial.note);
    } else {
      setType(defaultType);
      setAmountStr('');
      setCurrencyCode(data.settings.baseCurrency);
      setDate(todayISO());
      setNote('');
      const first = data.categories.find((c) => c.type === defaultType);
      setCategoryId(first?.id ?? '');
      setAccountId(lastUsedAccountId(data.transactions, data.accounts));
    }
  }, [
    visible,
    initial,
    defaultType,
    data.settings.baseCurrency,
    data.categories,
    data.accounts,
    data.transactions,
  ]);

  useEffect(() => {
    if (!categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0]?.id ?? '');
    }
  }, [categories, categoryId]);

  const currency = currencyByCode(data.settings, currencyCode);
  const OPERATORS = ['+', '−', '×', '÷', '(', ')'];
  const isExpression = /[+\-−×÷*/()%]/.test(amountStr);
  const expressionResult = isExpression ? evaluateExpression(amountStr) : null;
  const amount = expressionResult?.ok
    ? expressionResult.value
    : parseAmountInput(amountStr);
  const inBase = amount * (currency.rate > 0 ? currency.rate : 1);
  const showConversion = currency.code !== data.settings.baseCurrency && amount > 0;

  const pressKey = (key: string) => {
    if (OPERATORS.includes(key)) {
      if (amountStr.length >= 24) return;
      setAmountStr(amountStr + key);
      return;
    }
    if (key === ',' && isExpression) {
      const lastNumber = amountStr.split(/[+\-−×÷*/()%]/).pop() ?? '';
      if (lastNumber.includes(',')) return;
      if (amountStr.length === 0 || /[+\-−×÷*/()%]$/.test(amountStr)) {
        setAmountStr(`${amountStr}0,`);
        return;
      }
      setAmountStr(`${amountStr},`);
      return;
    }
    if (key === ',' && amountStr.includes(',')) return;
    if (isExpression) {
      if (amountStr.length >= 24) return;
      setAmountStr(amountStr + key);
      return;
    }
    if (key === ',') {
      if (amountStr.includes(',')) return;
      setAmountStr(amountStr.length === 0 ? '0,' : `${amountStr},`);
      return;
    }
    const decimals = amountStr.split(',')[1];
    if (decimals !== undefined && decimals.length >= 2) return;
    if (amountStr.replace(',', '').length >= 9) return;
    setAmountStr(amountStr === '0' ? key : amountStr + key);
  };

  const backspace = () => setAmountStr((prev) => prev.slice(0, -1));

  const equals = () => {
    const result = evaluateExpression(amountStr);
    if (!result.ok) return;
    setAmountStr(formatCalcResult(result.value).replace('.', ','));
  };

  const save = () => {
    if (!(amount > 0) || !categoryId) return;
    const payload = {
      type,
      amount,
      currency: currency.code,
      rate: currency.rate > 0 ? currency.rate : 1,
      categoryId,
      accountId,
      date,
      note: note.trim(),
    };
    if (initial) {
      updateTransaction(initial.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  const askDelete = () => {
    if (!initial) return;
    Alert.alert(t('add.deleteTitle'), t('add.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteTransaction(initial.id);
          onClose();
        },
      },
    ]);
  };

  const displayAmount = (() => {
    if (amountStr.length === 0) return '0';
    if (isExpression) {
      return amountStr.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    }
    const [int, dec] = amountStr.split(',');
    const grouped = formatNumber(Number(int || '0'), 0);
    return dec !== undefined ? `${grouped},${dec}` : grouped;
  })();

  const accent = type === 'income' ? colors.income : colors.expense;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      presentationStyle="fullScreen"
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
            <Text style={styles.cancel}>{t('common.cancel')}</Text>
          </Pressable>
          <Text style={styles.headerTitle}>
            {initial ? t('add.editRecord') : t('add.newRecord')}
          </Text>
          {initial ? (
            <Pressable onPress={askDelete} hitSlop={10} style={styles.headerBtn}>
              <Text style={styles.delete}>{t('common.delete')}</Text>
            </Pressable>
          ) : (
            <View style={styles.headerBtn} />
          )}
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Segmented
            value={type}
            onChange={(k) => setType(k as TxType)}
            options={[
              { key: 'expense', label: t('add.expense'), color: colors.expense },
              { key: 'income', label: t('add.income'), color: colors.income },
            ]}
          />

          <View style={styles.amountBlock}>
            <Text
              style={[styles.amount, { color: amount > 0 ? accent : colors.textMuted }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {displayAmount}
            </Text>
            <View style={styles.amountMeta}>
              <CurrencyPill
                code={currency.code}
                symbol={currency.symbol}
                onPress={() => setShowCurrency(true)}
              />
              {showConversion ? (
                <Text style={styles.conversion}>
                  ≈ {formatNumber(inBase, 2)} {data.settings.baseCurrency}
                </Text>
              ) : null}
            </View>
          </View>

          <Text style={styles.sectionLabel}>{t('add.account')}</Text>
          <View style={styles.accountRow}>
            {data.accounts
              .filter((account) => !account.archived)
              .map((account) => {
                const active = account.id === accountId;
                return (
                  <Pressable
                    key={account.id}
                    onPress={() => {
                      setAccountId(account.id);
                      setCurrencyCode(account.currency);
                    }}
                    style={[styles.accountChip, active && styles.accountChipActive]}
                  >
                    <Text
                      style={[
                        styles.accountChipText,
                        active && styles.accountChipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {account.emoji} {account.name}
                    </Text>
                  </Pressable>
                );
              })}
          </View>

          <Text style={styles.sectionLabel}>{t('add.category')}</Text>
          <View style={styles.grid}>
            {categories.map((cat) => {
              const active = cat.id === categoryId;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[styles.catItem, active && styles.catItemActive]}
                >
                  <CategoryAvatar category={cat} size={44} />
                  <Text
                    style={[styles.catName, active && { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {categoryName(cat)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.metaRow}>
            <Pressable
              onPress={() => setShowCalendar(true)}
              style={({ pressed }) => [styles.metaBtn, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.metaIcon}>📅</Text>
              <Text style={styles.metaText} numberOfLines={1}>
                {formatDayHeader(date)}
              </Text>
            </Pressable>
          </View>

          <View style={styles.noteWrap}>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('add.comment')}
              placeholderTextColor={colors.textMuted}
              style={styles.noteInput}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              maxLength={120}
            />
          </View>
        </ScrollView>

        <View
          style={[
            styles.bottom,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          {noteFocused ? null : (
            <>
              <View style={styles.opRow}>
                {['+', '−', '×', '÷', '(', ')', '='].map((op) => (
                  <Pressable
                    key={op}
                    onPress={() => (op === '=' ? equals() : pressKey(op))}
                    style={({ pressed }) => [
                      styles.opKey,
                      op === '=' && styles.opKeyEquals,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.opKeyText,
                        op === '=' && styles.opKeyTextEquals,
                      ]}
                    >
                      {op}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Keypad onKey={pressKey} onBackspace={backspace} />
              <Button
                title={initial ? t('add.saveChanges') : t('add.submit')}
                onPress={save}
                disabled={!(amount > 0)}
                style={{ backgroundColor: accent, marginTop: spacing.md }}
              />
            </>
          )}
        </View>

        <CurrencyPickerModal
          inline
          visible={showCurrency}
          currencies={data.settings.currencies}
          baseCode={data.settings.baseCurrency}
          selected={currencyCode}
          onClose={() => setShowCurrency(false)}
          onSelect={setCurrencyCode}
        />
        <CalendarModal
          inline
          visible={showCalendar}
          value={date}
          onClose={() => setShowCalendar(false)}
          onSelect={setDate}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
  },
  headerBtn: { minWidth: 78 },
  cancel: { color: colors.textDim, fontSize: 15 },
  delete: { color: colors.expense, fontSize: 15, textAlign: 'right' },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  opRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  opKey: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opKeyEquals: { backgroundColor: colors.primarySoft },
  opKeyText: { color: colors.primaryHi, fontSize: 20, fontWeight: '600' },
  opKeyTextEquals: { fontWeight: '700' },
  amountBlock: { alignItems: 'center', marginTop: spacing.lg },
  amount: {
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -1.5,
    maxWidth: '100%',
  },
  amountMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  conversion: { color: colors.textMuted, fontSize: 12 },
  sectionLabel: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '600',
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  accountRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  accountChip: {
    height: 36,
    maxWidth: '48%',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  accountChipText: { color: colors.textDim, fontSize: 13 },
  accountChipTextActive: { color: colors.onPrimary, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  catItem: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    gap: 5,
  },
  catItemActive: { backgroundColor: colors.surface },
  catName: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  metaRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  metaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  metaIcon: { fontSize: 14 },
  metaText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  noteWrap: { marginTop: spacing.sm },
  noteInput: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: font.body,
  },
  bottom: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.bgElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
}));
