import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarModal } from '../components/CalendarModal';
import { Icon, type IconName } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { normalizeIcon } from '../lib/icons';
import { Button, EmptyState, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { ratesFromCurrencies } from '../lib/accounts';
import { formatDateShort, todayISO } from '../lib/date';
import { formatMoney, parseAmountInput, roundMoney } from '../lib/money';
import {
  daysBetween,
  monthlyCost,
  nextPaymentDate,
  subscriptionsSummary,
} from '../lib/subscriptions';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing } from '../theme';
import type { Account, Category, Subscription, SubscriptionPeriod } from '../types';

const PERIODS: SubscriptionPeriod[] = ['week', 'month', 'year'];

export function SubscriptionsScreen({ onClose }: { onClose: () => void }) {
  const { data, addSubscription, updateSubscription, deleteSubscription } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const rates = useMemo(
    () => ratesFromCurrencies(data.settings.currencies),
    [data.settings.currencies],
  );
  const base = data.settings.baseCurrency;
  const baseCurrency = data.settings.currencies.find((c) => c.code === base);
  const summary = useMemo(
    () => subscriptionsSummary(data.subscriptions, rates, base),
    [data.subscriptions, rates, base],
  );

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);

  const currencyOf = (code: string) =>
    data.settings.currencies.find((c) => c.code === code) ?? { code, symbol: code };
  const categoryOf = (id: string) =>
    data.categories.find((c) => c.id === id) ?? data.categories[0];

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const askDelete = (subscription: Subscription) => {
    Alert.alert(t('subscriptions.deleteTitle'), t('subscriptions.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => deleteSubscription(subscription.id),
      },
    ]);
  };

  const save = (payload: Omit<Subscription, 'id' | 'createdAt' | 'lastAppliedDate'>) => {
    if (editing) updateSubscription(editing.id, payload);
    else addSubscription(payload);
    setEditorOpen(false);
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={t('subscriptions.title')}
        onBack={onClose}
        rightLabel={t('subscriptions.addAction')}
        onRight={openNew}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>{t('subscriptions.monthly')}</Text>
          <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(summary.monthlyTotal, baseCurrency)}
          </Text>
          <View style={styles.totalRow}>
            <Text style={styles.totalMeta}>
              {t('subscriptions.yearly')}: {formatMoney(summary.yearlyTotal, baseCurrency)}
            </Text>
            {summary.mostExpensive ? (
              <Text style={styles.totalMeta} numberOfLines={1}>
                {t('subscriptions.mostExpensive')}: {summary.mostExpensive.subscription.name}
              </Text>
            ) : null}
          </View>
        </View>

        {data.subscriptions.length === 0 ? (
          <EmptyState icon="📦" title={t('subscriptions.empty')} text={t('subscriptions.emptyHint')} />
        ) : (
          [...data.subscriptions]
            .sort((a, b) => {
              const da = nextPaymentDate(a) ?? '9999-99-99';
              const db = nextPaymentDate(b) ?? '9999-99-99';
              return da < db ? -1 : 1;
            })
            .map((subscription) => {
              const next = nextPaymentDate(subscription);
              const left = next ? daysBetween(todayISO(), next) : null;
              return (
                <Pressable
                  key={subscription.id}
                  onPress={() => {
                    setEditing(subscription);
                    setEditorOpen(true);
                  }}
                  onLongPress={() => askDelete(subscription)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
                >
                  <View style={styles.iconBox}>
                    <Icon
                      name={normalizeIcon(subscription.icon, undefined, 'package')}
                      size={20}
                      color={colors.textDim}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {subscription.name}
                      {!subscription.active ? ` · ${t('subscriptions.pause')}` : ''}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {next ? formatDateShort(next) : '—'}
                      {next && left !== null
                        ? ` · ${
                            left === 0
                              ? t('subscriptions.today')
                              : t('subscriptions.inDays', { days: left })
                          }`
                        : ''}
                      {` · ${categoryName(categoryOf(subscription.categoryId))}`}
                    </Text>
                  </View>
                  <View style={styles.amounts}>
                    <Text style={styles.amount} numberOfLines={1}>
                      {formatMoney(subscription.amount, currencyOf(subscription.currency))}
                    </Text>
                    <Text style={styles.periodText}>
                      {subscription.period === 'week'
                        ? t('subscriptions.periodWeek')
                        : subscription.period === 'year'
                          ? t('subscriptions.periodYear')
                          : (subscription.everyMonths ?? 1) > 1
                            ? t('subscriptions.everyMonths', {
                                count: subscription.everyMonths ?? 1,
                              }).replace('N', String(subscription.everyMonths ?? 1))
                            : t('subscriptions.periodMonth')}
                    </Text>
                  </View>
                </Pressable>
              );
            })
        )}
      </ScrollView>

      <SubscriptionEditor
        visible={editorOpen}
        subscription={editing}
        currencies={data.settings.currencies}
        categories={data.categories}
        accounts={data.accounts}
        baseCurrency={base}
        onClose={() => setEditorOpen(false)}
        onSave={save}
        onDelete={editing ? () => askDelete(editing) : undefined}
      />
    </View>
  );
}

function SubscriptionEditor({
  visible,
  subscription,
  currencies,
  categories,
  accounts,
  baseCurrency,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  subscription: Subscription | null;
  currencies: Array<{ code: string; symbol: string }>;
  categories: Category[];
  accounts: Account[];
  baseCurrency: string;
  onClose: () => void;
  onSave: (payload: Omit<Subscription, 'id' | 'createdAt' | 'lastAppliedDate'>) => void;
  onDelete?: () => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('package');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(baseCurrency);
  const [period, setPeriod] = useState<SubscriptionPeriod>('month');
  const [everyMonths, setEveryMonths] = useState('1');
  const [firstDate, setFirstDate] = useState(todayISO());
  const [categoryId, setCategoryId] = useState(expenseCategories[0]?.id ?? '');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'main');
  const [note, setNote] = useState('');
  const [active, setActive] = useState(true);
  const [calendarOpen, setCalendarOpen] = useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setName(subscription?.name ?? '');
    setIcon(normalizeIcon(subscription?.icon, undefined, 'package'));
    setAmount(subscription ? String(subscription.amount).replace('.', ',') : '');
    setCurrency(subscription?.currency ?? baseCurrency);
    setPeriod(subscription?.period ?? 'month');
    setEveryMonths(String(subscription?.everyMonths ?? 1));
    setFirstDate(subscription?.firstPaymentDate ?? todayISO());
    setCategoryId(
      subscription?.categoryId && expenseCategories.some((c) => c.id === subscription.categoryId)
        ? subscription.categoryId
        : (expenseCategories[0]?.id ?? ''),
    );
    setAccountId(subscription?.accountId ?? accounts[0]?.id ?? 'main');
    setNote(subscription?.note ?? '');
    setActive(subscription?.active ?? true);
    setCalendarOpen(false);
  }, [visible, subscription, baseCurrency]);

  const parsed = parseAmountInput(amount);
  const canSave = name.trim().length > 0 && parsed > 0 && !!categoryId;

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
            {subscription ? t('subscriptions.editTitle') : t('subscriptions.newTitle')}
          </Text>

          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.label}>{t('subscriptions.name')}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('subscriptions.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={40}
            />

            <Text style={styles.label}>
              {t('subscriptions.amount')}, {currency}
            </Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <View style={styles.chips}>
              {currencies.map((c) => (
                <Pressable
                  key={c.code}
                  onPress={() => setCurrency(c.code)}
                  style={[styles.chip, c.code === currency && styles.chipActive]}
                >
                  <Text style={[styles.chipText, c.code === currency && styles.chipTextActive]}>
                    {c.code}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>{t('subscriptions.period')}</Text>
            <Segmented
              value={period}
              options={PERIODS.map((key) => ({
                key,
                label:
                  key === 'week'
                    ? t('subscriptions.periodWeek')
                    : key === 'month'
                      ? t('subscriptions.periodMonth')
                      : t('subscriptions.periodYear'),
              }))}
              onChange={(key) => setPeriod(key as SubscriptionPeriod)}
            />
            {period === 'month' ? (
              <>
                <Text style={styles.label}>{t('subscriptions.everyMonths')}</Text>
                <TextInput
                  value={everyMonths}
                  onChangeText={setEveryMonths}
                  keyboardType="number-pad"
                  style={styles.input}
                  maxLength={2}
                />
              </>
            ) : null}

            <Text style={styles.label}>{t('subscriptions.firstPayment')}</Text>
            <Pressable onPress={() => setCalendarOpen(true)} style={styles.dateButton}>
              <Text style={styles.dateText}>{formatDateShort(firstDate)}</Text>
            </Pressable>

            <Text style={styles.label}>{t('subscriptions.category')}</Text>
            <View style={styles.chips}>
              {expenseCategories.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setCategoryId(c.id)}
                  style={[styles.chip, c.id === categoryId && styles.chipActive]}
                >
                  <Text style={[styles.chipText, c.id === categoryId && styles.chipTextActive]}>
                    {categoryName(c)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>{t('subscriptions.account')}</Text>
            <View style={styles.chips}>
              {accounts
                .filter((a) => !a.archived)
                .map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setAccountId(a.id)}
                    style={[styles.chip, a.id === accountId && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, a.id === accountId && styles.chipTextActive]}>
                      {a.name}
                    </Text>
                  </Pressable>
                ))}
            </View>

            <Text style={styles.label}>{t('subscriptions.note')}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('subscriptions.notePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>{t('subscriptions.active')}</Text>
                <Text style={styles.switchHint}>{t('subscriptions.remindHint')}</Text>
              </View>
              <Switch
                value={active}
                onValueChange={setActive}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.bgElevated}
              />
            </View>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <Button
              title={t('subscriptions.save')}
              onPress={() => {
                if (!canSave) return;
                onSave({
                  name: name.trim(),
                  icon,
                  amount: roundMoney(parsed),
                  currency,
                  period,
                  everyMonths: period === 'month' ? Math.max(1, parseInt(everyMonths, 10) || 1) : 1,
                  firstPaymentDate: firstDate,
                  categoryId,
                  accountId,
                  note: note.trim(),
                  active,
                  remindDaysBefore: [7, 3],
                });
              }}
              disabled={!canSave}
              style={{ flex: 1 }}
            />
            {onDelete ? (
              <Pressable onPress={onDelete} hitSlop={6} style={styles.footerDelete}>
                <Text style={styles.footerDeleteText}>{t('common.delete')}</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>

        {calendarOpen ? (
          <CalendarModal
            inline
            visible
            value={firstDate}
            allowFuture={false}
            onClose={() => setCalendarOpen(false)}
            onSelect={(iso) => {
              setFirstDate(iso);
              setCalendarOpen(false);
            }}
          />
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  totalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  totalLabel: { color: colors.cardMuted, fontSize: 12 },
  totalValue: {
    color: colors.cardText,
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.8,
  },
  totalRow: { marginTop: spacing.sm, gap: 2 },
  totalMeta: { color: colors.cardMuted, fontSize: 12 },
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
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 20 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amounts: { alignItems: 'flex-end', maxWidth: 130 },
  amount: { color: colors.text, fontSize: 15, fontWeight: '700' },
  periodText: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingBottom: spacing.lg },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  footerDelete: { height: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  footerDeleteText: { color: colors.expense, fontSize: 14, fontWeight: '600' },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontSize: 13 },
  chipTextActive: { color: colors.onPrimary, fontWeight: '700' },
  dateButton: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  dateText: { color: colors.text, fontSize: 15 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  switchLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  switchHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
}));
