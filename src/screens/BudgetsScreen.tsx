import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryAvatar } from '../components/TxRow';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { Button, EmptyState } from '../components/ui';
import { currentMonthKey } from '../lib/date';
import { budgetProgress } from '../lib/budgets';
import { formatMoney, formatNumber, parseAmountInput } from '../lib/money';
import { baseCurrencyOf } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing, themedStyles } from '../theme';
import type { Category } from '../types';

export function BudgetsScreen({ onClose }: { onClose: () => void }) {
  const { data, setBudget } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<Category | null>(null);
  const [value, setValue] = useState('');

  const base = baseCurrencyOf(data.settings);
  const monthKey = currentMonthKey();
  const progress = useMemo(
    () => budgetProgress(data.transactions, data.budgets, monthKey, data.categories),
    [data.transactions, data.budgets, data.categories, monthKey],
  );
  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense'),
    [data.categories],
  );

  const byCategory = useMemo(() => {
    const map = new Map(progress.map((p) => [p.categoryId, p]));
    return (id: string) => map.get(id);
  }, [progress]);

  const openEdit = (category: Category) => {
    setEditing(category);
    const limit = data.budgets[category.id];
    setValue(limit ? String(limit).replace('.', ',') : '');
  };

  const save = () => {
    if (!editing) return;
    const amount = parseAmountInput(value);
    setBudget(editing.id, amount);
    setEditing(null);
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert(
      t('budgets.removeTitle'),
      t('budgets.removeText', { name: categoryName(editing) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('budgets.removeConfirm'),
        style: 'destructive',
        onPress: () => {
          setBudget(editing.id, 0);
          setEditing(null);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.back}>‹ {t('common.back')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('budgets.title')}</Text>
        <View style={styles.headerBtn} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hint}>{t('budgets.hint', { code: base.code })}</Text>

        {expenseCategories.map((category) => {
          const item = byCategory(category.id);
          const limit = item?.limit ?? 0;
          const spent = item?.spent ?? 0;
          const ratio = limit > 0 ? Math.min(spent / limit, 1) : 0;
          const over = limit > 0 && spent > limit;
          return (
            <Pressable
              key={category.id}
              onPress={() => openEdit(category)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
            >
              <CategoryAvatar category={category} />
              <View style={styles.rowBody}>
                <View style={styles.rowTop}>
                  <Text style={styles.name}>{categoryName(category)}</Text>
                  <Text style={styles.amount}>
                    {limit > 0
                      ? t('budgets.of', {
                          spent: formatMoney(spent, base),
                          limit: formatMoney(limit, base),
                        })
                      : t('budgets.noLimit')}
                  </Text>
                </View>
                {limit > 0 ? (
                  <>
                    <View style={styles.track}>
                      <View
                        style={[
                          styles.fill,
                          {
                            width: `${Math.max(ratio * 100, 2)}%`,
                            backgroundColor: over
                              ? colors.expense
                              : ratio >= 0.8
                                ? colors.warning
                                : colors.primary,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.meta, over && { color: colors.expense }]}>
                      {over
                        ? t('budgets.over', { amount: formatMoney(spent - limit, base) })
                        : t('budgets.left', { amount: formatMoney(limit - spent, base) })}
                    </Text>
                  </>
                ) : null}
              </View>
            </Pressable>
          );
        })}

        {expenseCategories.length === 0 ? (
          <EmptyState icon="🗂" title={t('budgets.empty')} />
        ) : null}
      </ScrollView>

      <Modal
        visible={!!editing}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{editing?.name}</Text>
            <Text style={styles.sheetHint}>
              {t('budgets.monthLimit', { code: base.code })}
            </Text>
            <TextInput
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
            />
            {value ? (
              <Text style={styles.preview}>
                {formatNumber(parseAmountInput(value), 0)} {base.symbol}
              </Text>
            ) : null}
            <Button
              title={t('budgets.saveLimit')}
              onPress={save}
              style={{ marginTop: spacing.lg }}
            />
            {data.budgets[editing?.id ?? ''] > 0 ? (
              <Button
                title={t('budgets.removeLimit')}
                variant="ghost"
                onPress={remove}
                textStyle={{ color: colors.expense }}
                style={{ marginTop: spacing.sm, backgroundColor: 'transparent' }}
              />
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerBtn: { minWidth: 80 },
  back: { color: colors.textDim, fontSize: 15 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rowBody: { flex: 1 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  amount: { color: colors.textDim, fontSize: 12 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  fill: { height: 6, borderRadius: 3 },
  meta: { color: colors.textMuted, fontSize: 11, marginTop: 6 },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  sheetHint: { color: colors.textMuted, fontSize: 12, marginTop: 4, marginBottom: spacing.md },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '700',
  },
  preview: { color: colors.textDim, fontSize: 13, marginTop: spacing.sm },
}));
