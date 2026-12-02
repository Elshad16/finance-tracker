import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarModal } from '../components/CalendarModal';
import { Button, EmptyState, Segmented } from '../components/ui';
import { useT } from '../i18n';
import { ratesFromCurrencies } from '../lib/accounts';
import { debtIsOverdue, debtRemaining, debtsSummary, openDebts } from '../lib/debts';
import { formatDateShort, todayISO } from '../lib/date';
import { formatMoney, parseAmountInput } from '../lib/money';
import { cancelDebtReminder, scheduleDebtReminder } from '../lib/notifications';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing } from '../theme';
import type { Account, Debt, DebtDirection } from '../types';

export function DebtsScreen({ onClose }: { onClose: () => void }) {
  const { data, addDebt, updateDebt, deleteDebt, addDebtPayment, deleteDebtPayment } =
    useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const rates = useMemo(
    () => ratesFromCurrencies(data.settings.currencies),
    [data.settings.currencies],
  );
  const base = data.settings.baseCurrency;
  const summary = useMemo(
    () => debtsSummary(data.debts, rates, base),
    [data.debts, rates, base],
  );

  const [direction, setDirection] = useState<DebtDirection>('owedToMe');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [paymentFor, setPaymentFor] = useState<Debt | null>(null);

  const list = useMemo(() => openDebts(data.debts, direction), [data.debts, direction]);
  const total = direction === 'owedToMe' ? summary.owedToMeBase : summary.iOweBase;
  const baseCurrency = data.settings.currencies.find((c) => c.code === base);

  const currencyOf = (code: string) =>
    data.settings.currencies.find((c) => c.code === code);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const askDeleteDebt = (debt: Debt) => {
    Alert.alert(t('debts.deleteTitle'), t('debts.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteDebt(debt.id);
          cancelDebtReminder(debt.id);
        },
      },
    ]);
  };

  const askDeletePayment = (debt: Debt, paymentId: string) => {
    Alert.alert(t('debts.paymentDeleteTitle'), t('debts.paymentDeleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => deleteDebtPayment(debt.id, paymentId),
      },
    ]);
  };

  const saveDebt = async (
    payload: Omit<Debt, 'id' | 'payments' | 'createdAt' | 'reminderId'>,
    reflectAccountId: string | null,
    remind: boolean,
  ) => {
    let id: string;
    if (editing) {
      updateDebt(editing.id, payload);
      id = editing.id;
    } else {
      id = addDebt(
        payload,
        reflectAccountId
          ? { reflectAccountId, reflectDate: todayISO() }
          : undefined,
      );
    }

    if (payload.dueDate && remind) {
      const result = await scheduleDebtReminder({
        debtId: id,
        person: payload.person,
        amount: formatMoney(payload.amount, currencyOf(payload.currency)),
        dueDate: payload.dueDate,
      });
      if (result.ok) updateDebt(id, { reminderId: result.identifier });
    } else {
      await cancelDebtReminder(id);
      if (editing?.reminderId) updateDebt(id, { reminderId: undefined });
    }

    setEditorOpen(false);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.back}>‹ {t('common.back')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('debts.title')}</Text>
        <Pressable onPress={openNew} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.add}>{t('debts.addAction')}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <Segmented
          value={direction}
          options={[
            { key: 'owedToMe', label: t('debts.owedToMe'), color: colors.income },
            { key: 'iOwe', label: t('debts.iOwe'), color: colors.expense },
          ]}
          onChange={(key) => setDirection(key as DebtDirection)}
        />

        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>
            {direction === 'owedToMe' ? t('debts.owedToMe') : t('debts.iOwe')}
          </Text>
          <Text
            style={[
              styles.totalValue,
              direction === 'iOwe' && { color: colors.expense },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatMoney(total, baseCurrency)}
          </Text>
          {summary.overdueCount > 0 ? (
            <Text style={styles.overdueTotal}>{t('debts.overdue')}</Text>
          ) : null}
        </View>

        {list.length === 0 ? (
          <EmptyState
            icon="🤝"
            title={direction === 'owedToMe' ? t('debts.emptyOwedToMe') : t('debts.emptyIOwe')}
          />
        ) : (
          list.map((debt) => {
            const remaining = debtRemaining(debt);
            const overdue = debtIsOverdue(debt);
            return (
              <Pressable
                key={debt.id}
                onPress={() => {
                  setEditing(debt);
                  setEditorOpen(true);
                }}
                onLongPress={() => askDeleteDebt(debt)}
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.cardTop}>
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor:
                          debt.direction === 'owedToMe'
                            ? `${colors.income}22`
                            : `${colors.expense}22`,
                      },
                    ]}
                  >
                    <Text style={styles.avatarText}>
                      {debt.person.trim().charAt(0).toUpperCase() || '?'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.person} numberOfLines={1}>
                      {debt.person}
                    </Text>
                    <Text style={styles.meta}>
                      {debt.dueDate
                        ? formatDateShort(debt.dueDate)
                        : t('debts.noDueDate')}
                      {overdue ? ` · ${t('debts.overdue')}` : ''}
                    </Text>
                  </View>
                  <View style={styles.amounts}>
                    <Text
                      style={[styles.remaining, overdue && { color: colors.expense }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatMoney(remaining, currencyOf(debt.currency))}
                    </Text>
                    <Text style={styles.original} numberOfLines={1}>
                      {t('debts.of')} {formatMoney(debt.amount, currencyOf(debt.currency))}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => setPaymentFor(debt)}
                    style={({ pressed }) => [
                      styles.payButton,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={styles.payButtonText}>{t('debts.addPayment')}</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <DebtEditor
        visible={editorOpen}
        debt={editing}
        baseCurrency={base}
        currencies={data.settings.currencies}
        accounts={data.accounts}
        onClose={() => setEditorOpen(false)}
        onSave={saveDebt}
        onDelete={editing ? () => askDeleteDebt(editing) : undefined}
        onDeletePayment={
          editing ? (paymentId) => askDeletePayment(editing, paymentId) : undefined
        }
      />

      <PaymentModal
        visible={paymentFor !== null}
        debt={paymentFor}
        accounts={data.accounts.filter((a) => !a.archived)}
        currencyOf={currencyOf}
        onClose={() => setPaymentFor(null)}
        onSave={(input) => {
          if (!paymentFor) return;
          addDebtPayment(paymentFor.id, input);
          setPaymentFor(null);
        }}
      />
    </View>
  );
}

function DebtEditor({
  visible,
  debt,
  baseCurrency,
  currencies,
  accounts,
  onClose,
  onSave,
  onDelete,
  onDeletePayment,
}: {
  visible: boolean;
  debt: Debt | null;
  baseCurrency: string;
  currencies: Array<{ code: string; symbol: string }>;
  accounts: Account[];
  onClose: () => void;
  onSave: (
    payload: Omit<Debt, 'id' | 'payments' | 'createdAt' | 'reminderId'>,
    reflectAccountId: string | null,
    remind: boolean,
  ) => void;
  onDelete?: () => void;
  onDeletePayment?: (paymentId: string) => void;
}) {
  const { t } = useT();
  const [direction, setDirection] = useState<DebtDirection>('owedToMe');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(baseCurrency);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [reflect, setReflect] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'main');
  const [remind, setRemind] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setDirection(debt?.direction ?? 'owedToMe');
    setPerson(debt?.person ?? '');
    setAmount(debt ? String(debt.amount).replace('.', ',') : '');
    setCurrency(debt?.currency ?? baseCurrency);
    setDueDate(debt?.dueDate ?? '');
    setNote(debt?.note ?? '');
    setReflect(false);
    setAccountId(accounts[0]?.id ?? 'main');
    setRemind(!!debt?.reminderId);
    setCalendarOpen(false);
  }, [visible, debt, baseCurrency, accounts]);

  const activeCurrencies = currencies.filter((c) => c.code === currency);
  const currencyDef = activeCurrencies[0] ?? {
    code: currency,
    symbol: currency,
  };
  const parsedAmount = parseAmountInput(amount);
  const canSave = person.trim().length > 0 && parsedAmount > 0;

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
            {debt ? t('debts.editTitle') : t('debts.newTitle')}
          </Text>

          <Segmented
            value={direction}
            options={[
              { key: 'owedToMe', label: t('debts.owedToMe'), color: colors.income },
              { key: 'iOwe', label: t('debts.iOwe'), color: colors.expense },
            ]}
            onChange={(key) => setDirection(key as DebtDirection)}
          />

          <Text style={styles.label}>{t('debts.person')}</Text>
          <TextInput
            value={person}
            onChangeText={setPerson}
            placeholder={t('debts.personPlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={60}
          />

          <Text style={styles.label}>{t('debts.amount')}, {currencyDef.code}</Text>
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
                <Text
                  style={[styles.chipText, c.code === currency && styles.chipTextActive]}
                >
                  {c.code}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{t('debts.dueDate')}</Text>
          <Pressable onPress={() => setCalendarOpen((v) => !v)} style={styles.dateButton}>
            <Text style={styles.dateText}>
              {dueDate ? formatDateShort(dueDate) : t('debts.noDueDate')}
            </Text>
            {dueDate ? (
              <Pressable
                onPress={() => {
                  setDueDate('');
                  setRemind(false);
                }}
                hitSlop={8}
              >
                <Text style={styles.clearDate}>×</Text>
              </Pressable>
            ) : null}
          </Pressable>

          {calendarOpen ? (
            <View style={{ marginTop: spacing.sm }}>
              <CalendarModal
                inline
                visible
                value={dueDate || todayISO()}
                allowFuture
                onClose={() => setCalendarOpen(false)}
                onSelect={(iso) => {
                  setDueDate(iso);
                  setCalendarOpen(false);
                }}
              />
            </View>
          ) : null}

          {dueDate ? (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>{t('debts.remind')}</Text>
              <Switch
                value={remind}
                onValueChange={setRemind}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.bgElevated}
              />
            </View>
          ) : null}

          <Text style={styles.label}>{t('debts.note')}</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('debts.notePlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          {debt ? (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>
                {t('debts.payments')}: {debt.payments.length}
              </Text>
            </View>
          ) : (
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>{t('debts.reflect')}</Text>
                <Text style={styles.switchHint}>{t('debts.reflectHint')}</Text>
              </View>
              <Switch
                value={reflect}
                onValueChange={setReflect}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.bgElevated}
              />
            </View>
          )}

          {!debt && reflect ? (
            <>
              <Text style={styles.label}>{t('debts.account')}</Text>
              <View style={styles.chips}>
                {accounts
                  .filter((a) => !a.archived)
                  .map((a) => (
                    <Pressable
                      key={a.id}
                      onPress={() => setAccountId(a.id)}
                      style={[styles.chip, a.id === accountId && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          a.id === accountId && styles.chipTextActive,
                        ]}
                      >
                        {a.emoji} {a.name}
                      </Text>
                    </Pressable>
                  ))}
              </View>
            </>
          ) : null}

          {debt && debt.payments.length > 0 && onDeletePayment ? (
            <View style={{ marginTop: spacing.sm }}>
              {debt.payments.map((payment) => (
                <Pressable
                  key={payment.id}
                  onLongPress={() => onDeletePayment(payment.id)}
                  style={styles.paymentRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paymentAmount}>
                      {formatMoney(payment.amount, {
                        symbol: debt.currency,
                      })}
                    </Text>
                    <Text style={styles.paymentMeta}>
                      {formatDateShort(payment.date)}
                      {payment.note ? ` · ${payment.note}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.paymentHint}>•••</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Button
            title={t('debts.save')}
            onPress={() => {
              if (!canSave) return;
              onSave(
                {
                  direction,
                  person: person.trim(),
                  amount: parsedAmount,
                  currency,
                  dueDate: dueDate || undefined,
                  note: note.trim(),
                },
                !debt && reflect ? accountId : null,
                remind,
              );
            }}
            disabled={!canSave}
            style={{ marginTop: spacing.lg }}
          />

          {onDelete ? (
            <Button
              title={t('common.delete')}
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

function PaymentModal({
  visible,
  debt,
  accounts,
  currencyOf,
  onClose,
  onSave,
}: {
  visible: boolean;
  debt: Debt | null;
  accounts: Account[];
  currencyOf: (code: string) => { code: string; symbol: string } | undefined;
  onClose: () => void;
  onSave: (input: {
    amount: number;
    date: string;
    note: string;
    accountId?: string;
    reflect: boolean;
  }) => void;
}) {
  const { t } = useT();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [reflect, setReflect] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'main');

  React.useEffect(() => {
    if (!visible || !debt) return;
    const remaining = debtRemaining(debt);
    setAmount(remaining > 0 ? String(remaining).replace('.', ',') : '');
    setNote('');
    setReflect(false);
    setAccountId(accounts[0]?.id ?? 'main');
  }, [visible, debt, accounts]);

  const parsed = parseAmountInput(amount);
  const canSave = parsed > 0;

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
          <Text style={styles.sheetTitle}>{t('debts.paymentTitle')}</Text>
          {debt ? (
            <Text style={styles.sheetSubtitle} numberOfLines={1}>
              {debt.person} · {formatMoney(debtRemaining(debt), currencyOf(debt.currency))}
            </Text>
          ) : null}

          <Text style={styles.label}>{t('debts.paymentAmount')}</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.label}>{t('debts.note')}</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('debts.notePlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>{t('debts.reflect')}</Text>
              <Text style={styles.switchHint}>{t('debts.reflectHint')}</Text>
            </View>
            <Switch
              value={reflect}
              onValueChange={setReflect}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.bgElevated}
            />
          </View>

          {reflect ? (
            <>
              <Text style={styles.label}>{t('debts.account')}</Text>
              <View style={styles.chips}>
                {accounts.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setAccountId(a.id)}
                    style={[styles.chip, a.id === accountId && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, a.id === accountId && styles.chipTextActive]}
                    >
                      {a.emoji} {a.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          <Button
            title={t('debts.save')}
            onPress={() => {
              if (!canSave) return;
              onSave({
                amount: parsed,
                date: todayISO(),
                note: note.trim(),
                accountId: reflect ? accountId : undefined,
                reflect,
              });
            }}
            disabled={!canSave}
            style={{ marginTop: spacing.lg }}
          />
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
  headerBtn: { minWidth: 84 },
  back: { color: colors.textDim, fontSize: 15 },
  add: { color: colors.primaryHi, fontSize: 15, fontWeight: '600', textAlign: 'right' },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: { paddingHorizontal: spacing.lg },
  totalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginTop: spacing.md,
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
  overdueTotal: { color: '#FFA3A3', fontSize: 12, marginTop: 6, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontSize: 17, fontWeight: '700' },
  person: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amounts: { alignItems: 'flex-end', maxWidth: 150 },
  remaining: { color: colors.text, fontSize: 15, fontWeight: '700' },
  original: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  cardActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.sm },
  payButton: {
    paddingHorizontal: spacing.md,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payButtonText: { color: colors.primaryHi, fontSize: 13, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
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
  sheetTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  sheetSubtitle: { color: colors.textDim, fontSize: 13, marginTop: -spacing.sm, marginBottom: spacing.sm },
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  dateText: { color: colors.text, fontSize: 15 },
  clearDate: { color: colors.textMuted, fontSize: 18, paddingHorizontal: 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  switchLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  switchHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  paymentAmount: { color: colors.text, fontSize: 14, fontWeight: '600' },
  paymentMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  paymentHint: { color: colors.textMuted, fontSize: 14 },
}));
