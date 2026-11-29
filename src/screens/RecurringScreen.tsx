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
import { Button, EmptyState, Segmented } from '../components/ui';
import { formatMoney, parseAmountInput } from '../lib/money';
import { baseCurrencyOf, categoryOf } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing, themedStyles } from '../theme';
import type { RecurringRule, TxType } from '../types';

const DAY_CHOICES = [1, 2, 3, 5, 7, 10, 15, 20, 25, 28];

export function RecurringScreen({ onClose }: { onClose: () => void }) {
  const { data, addRecurring, updateRecurring, deleteRecurring } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const base = baseCurrencyOf(data.settings);

  const askDelete = (rule: RecurringRule) => {
    Alert.alert(t('recurring.deleteTitle'), t('recurring.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => deleteRecurring(rule.id),
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.back}>‹ {t('common.back')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('recurring.title')}</Text>
        <Pressable
          onPress={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
          hitSlop={10}
          style={styles.headerBtn}
        >
          <Text style={styles.add}>{t('recurring.newAction')}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hint}>{t('recurring.hint')}</Text>

        {data.recurring.length === 0 ? (
          <EmptyState
            icon="🔁"
            title={t('recurring.emptyTitle')}
            text={t('recurring.emptyText')}
          />
        ) : (
          data.recurring.map((rule) => {
            const category = categoryOf(data.categories, rule.categoryId);
            const income = rule.type === 'income';
            return (
              <Pressable
                key={rule.id}
                onPress={() => {
                  setEditing(rule);
                  setEditorOpen(true);
                }}
                onLongPress={() => askDelete(rule)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
              >
                <CategoryAvatar category={category} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{categoryName(category)}</Text>
                  <Text style={styles.meta}>
                    {t('recurring.dayOfMonth', { day: rule.dayOfMonth })} ·{' '}
                    {rule.lastAppliedMonth ? t('recurring.applied') : t('recurring.notApplied')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amount, income && { color: colors.income }]}>
                    {income ? '+' : '−'}
                    {formatMoney(rule.amount, base)}
                  </Text>
                  <Pressable
                    onPress={() => updateRecurring(rule.id, { enabled: !rule.enabled })}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.toggle,
                        { color: rule.enabled ? colors.income : colors.textMuted },
                      ]}
                    >
                      {rule.enabled ? t('recurring.enabled') : t('recurring.disabled')}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })
        )}
        <Text style={styles.footerHint}>{t('recurring.editHint')}</Text>
      </ScrollView>

      <RecurringEditor
        visible={editorOpen}
        rule={editing}
        onClose={() => setEditorOpen(false)}
        onSave={(payload) => {
          if (editing) updateRecurring(editing.id, payload);
          else addRecurring({ ...payload, enabled: true });
          setEditorOpen(false);
        }}
        onDelete={
          editing
            ? () => {
                setEditorOpen(false);
                askDelete(editing);
              }
            : undefined
        }
      />
    </View>
  );
}

function RecurringEditor({
  visible,
  rule,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  rule: RecurringRule | null;
  onClose: () => void;
  onSave: (payload: {
    type: TxType;
    amount: number;
    currency: string;
    rate: number;
    categoryId: string;
    note: string;
    dayOfMonth: number;
  }) => void;
  onDelete?: () => void;
}) {
  const { data } = useApp();
  const { t } = useT();
  const base = baseCurrencyOf(data.settings);
  const [type, setType] = useState<TxType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [day, setDay] = useState(5);
  const [note, setNote] = useState('');

  const categories = useMemo(
    () => data.categories.filter((c) => c.type === type),
    [data.categories, type],
  );

  React.useEffect(() => {
    if (!visible) return;
    setType(rule?.type ?? 'expense');
    setAmountStr(rule ? String(rule.amount).replace('.', ',') : '');
    setCategoryId(rule?.categoryId ?? '');
    setDay(rule?.dayOfMonth ?? 5);
    setNote(rule?.note ?? '');
  }, [visible, rule]);

  React.useEffect(() => {
    if (!categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0]?.id ?? '');
    }
  }, [categories, categoryId]);

  const amount = parseAmountInput(amountStr);
  const accent = type === 'income' ? colors.income : colors.expense;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>
            {rule ? t('recurring.editTitle') : t('recurring.newTitle')}
          </Text>

          <Segmented
            value={type}
            onChange={(key) => setType(key as TxType)}
            options={[
              { key: 'expense', label: t('add.expense'), color: colors.expense },
              { key: 'income', label: t('add.income'), color: colors.income },
            ]}
          />

          <Text style={styles.label}>{t('recurring.amount', { code: base.code })}</Text>
          <TextInput
            value={amountStr}
            onChangeText={setAmountStr}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.label}>{t('recurring.category')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
            <View style={styles.chips}>
              {categories.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[
                    styles.chip,
                    cat.id === categoryId && {
                      borderColor: cat.color,
                      backgroundColor: `${cat.color}22`,
                    },
                  ]}
                >
                  <Text style={styles.chipText}>
                    {cat.icon} {categoryName(cat)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          <Text style={styles.label}>{t('recurring.day')}</Text>
          <View style={styles.days}>
            {DAY_CHOICES.map((value) => (
              <Pressable
                key={value}
                onPress={() => setDay(value)}
                style={[styles.day, value === day && styles.dayActive]}
              >
                <Text style={[styles.dayText, value === day && styles.dayTextActive]}>
                  {value}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{t('recurring.comment')}</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('recurring.commentPlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={80}
          />

          <Button
            title={rule ? t('recurring.saveRule') : t('recurring.addRule')}
            onPress={() => {
              if (!(amount > 0) || !categoryId) return;
              onSave({
                type,
                amount,
                currency: base.code,
                rate: 1,
                categoryId,
                note: note.trim(),
                dayOfMonth: day,
              });
            }}
            disabled={!(amount > 0) || !categoryId}
            style={{ marginTop: spacing.lg, backgroundColor: accent }}
          />
          {onDelete ? (
            <Button
              title={t('recurring.deleteRule')}
              variant="ghost"
              onPress={onDelete}
              textStyle={{ color: colors.expense }}
              style={{ marginTop: spacing.sm, backgroundColor: 'transparent' }}
            />
          ) : null}
        </Pressable>
      </Pressable>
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
    paddingVertical: spacing.md,
  },
  headerBtn: { minWidth: 80 },
  back: { color: colors.textDim, fontSize: 15 },
  add: { color: colors.primaryHi, fontSize: 15, fontWeight: '600', textAlign: 'right' },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  hint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: spacing.lg },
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
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  amount: { color: colors.text, fontSize: 15, fontWeight: '700' },
  toggle: { fontSize: 11, marginTop: 4, fontWeight: '600' },
  footerHint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: spacing.md },
  label: { color: colors.textMuted, fontSize: 12, marginTop: spacing.md, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipText: { color: colors.text, fontSize: 13 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  day: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  dayTextActive: { color: colors.onPrimary },
}));
