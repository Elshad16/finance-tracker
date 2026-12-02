import { themedStyles } from '../theme';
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

import { Icon, type IconName } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, Divider, EmptyState, SectionTitle } from '../components/ui';
import { useT } from '../i18n';
import {
  accountBalance,
  ratesFromCurrencies,
  totalBalanceInBase,
} from '../lib/accounts';
import { formatDateShort, todayISO } from '../lib/date';
import { CATEGORY_ICONS, iconForAccount, normalizeIcon } from '../lib/icons';
import { formatMoney, parseAmountInput } from '../lib/money';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing } from '../theme';
import type { Account, Transfer } from '../types';

export function AccountsScreen({ onClose }: { onClose: () => void }) {
  const { data, addAccount, updateAccount, deleteAccount, addTransfer, deleteTransfer } =
    useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const rates = useMemo(
    () => ratesFromCurrencies(data.settings.currencies),
    [data.settings.currencies],
  );
  const base = data.settings.baseCurrency;
  const total = useMemo(
    () =>
      totalBalanceInBase(
        data.accounts,
        data.transactions,
        data.transfers,
        rates,
        data.goals,
      ),
    [data.accounts, data.transactions, data.transfers, rates, data.goals],
  );

  const [editing, setEditing] = useState<Account | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const sortedTransfers = useMemo(
    () => [...data.transfers].sort((a, b) => b.createdAt - a.createdAt),
    [data.transfers],
  );

  const askDeleteTransfer = (transfer: Transfer) => {
    Alert.alert(t('accounts.transferDeleteTitle'), t('accounts.transferDeleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => deleteTransfer(transfer.id),
      },
    ]);
  };

  const askDeleteAccount = (account: Account) => {
    if (data.accounts.length <= 1) {
      Alert.alert(t('accounts.lastAccountTitle'), t('accounts.lastAccountText'));
      return;
    }
    const fallback = data.accounts.find((a) => a.id !== account.id);
    const hasData =
      data.transactions.some((tx) => (tx.accountId ?? 'main') === account.id) ||
      data.transfers.some(
        (tr) => tr.fromAccountId === account.id || tr.toAccountId === account.id,
      );

    if (!hasData || !fallback) {
      Alert.alert(t('accounts.deleteTitle'), t('accounts.deleteText'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            if (fallback) deleteAccount(account.id, fallback.id);
            setEditorOpen(false);
          },
        },
      ]);
      return;
    }

    Alert.alert(t('accounts.deleteTitle'), t('accounts.deletePrompt'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('accounts.archive'),
        onPress: () => {
          updateAccount(account.id, { archived: true });
          setEditorOpen(false);
        },
      },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteAccount(account.id, fallback.id);
          setEditorOpen(false);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={t('accounts.title')}
        onBack={onClose}
        rightLabel={t('accounts.addAction')}
        onRight={openNew}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>{t('accounts.total')}</Text>
          <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(
              total,
              data.settings.currencies.find((c) => c.code === base),
            )}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <Button
            title={t('accounts.transfer')}
            onPress={() => setTransferOpen(true)}
            style={{ flex: 1 }}
          />
        </View>

        {data.accounts.length === 0 ? (
          <EmptyState icon="💳" title={t('accounts.empty')} />
        ) : (
          data.accounts.map((account) => {
            const balance = accountBalance(
              account,
              data.transactions,
              data.transfers,
              rates,
              data.goals,
            );
            return (
              <Pressable
                key={account.id}
                onPress={() => {
                  setEditing(account);
                  setEditorOpen(true);
                }}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
              >
                <View style={[styles.avatar, { backgroundColor: `${account.color}22` }]}>
                  <Icon
                    name={iconForAccount(account.id, account.emoji)}
                    size={20}
                    color={account.color}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {account.name}
                    {account.archived ? ` · ${t('accounts.archived')}` : ''}
                  </Text>
                  <Text style={styles.meta}>{account.currency}</Text>
                </View>
                <Text
                  style={[styles.balance, balance < 0 && { color: colors.expense }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatMoney(
                    balance,
                    data.settings.currencies.find((c) => c.code === account.currency),
                  )}
                </Text>
              </Pressable>
            );
          })
        )}

        {sortedTransfers.length > 0 ? (
          <>
            <SectionTitle>{t('accounts.transfers')}</SectionTitle>
            {sortedTransfers.map((transfer) => {
              const from = data.accounts.find((a) => a.id === transfer.fromAccountId);
              const to = data.accounts.find((a) => a.id === transfer.toAccountId);
              const fromCurrency = data.settings.currencies.find(
                (c) => c.code === from?.currency,
              );
              return (
                <Pressable
                  key={transfer.id}
                  onLongPress={() => askDeleteTransfer(transfer)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
                >
                  <View style={[styles.avatar, { backgroundColor: colors.surfaceAlt }]}>
                    <Icon name="repeat" size={20} color={colors.textDim} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {from?.name ?? '—'} → {to?.name ?? '—'}
                      {to?.name ?? '—'}
                    </Text>
                    <Text style={styles.meta}>{formatDateShort(transfer.date)}</Text>
                  </View>
                  <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(transfer.amountFrom, fromCurrency)}
                  </Text>
                </Pressable>
              );
            })}
          </>
        ) : null}
      </ScrollView>

      <AccountEditor
        visible={editorOpen}
        account={editing}
        defaultCurrency={base}
        currencies={data.settings.currencies}
        onClose={() => setEditorOpen(false)}
        onSave={(payload) => {
          if (editing) updateAccount(editing.id, payload);
          else addAccount(payload);
          setEditorOpen(false);
        }}
        onArchive={
          editing
            ? () => {
                updateAccount(editing.id, { archived: !editing.archived });
                setEditorOpen(false);
              }
            : undefined
        }
        onDelete={editing ? () => askDeleteAccount(editing) : undefined}
      />

      <TransferModal
        visible={transferOpen}
        accounts={data.accounts.filter((a) => !a.archived)}
        rates={rates}
        onClose={() => setTransferOpen(false)}
        onSave={(payload) => {
          addTransfer(payload);
          setTransferOpen(false);
        }}
      />
    </View>
  );
}

function AccountEditor({
  visible,
  account,
  defaultCurrency,
  currencies,
  onClose,
  onSave,
  onArchive,
  onDelete,
}: {
  visible: boolean;
  account: Account | null;
  defaultCurrency: string;
  currencies: Array<{ code: string; symbol: string }>;
  onClose: () => void;
  onSave: (payload: Omit<Account, 'id'>) => void;
  onArchive?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('💳');
  const [icon, setIcon] = useState<IconName>('card');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [initial, setInitial] = useState('');

  React.useEffect(() => {
    if (!visible) return;
    setName(account?.name ?? '');
    setEmoji(account?.emoji ?? '💳');
    setIcon(normalizeIcon(account?.icon, account?.emoji, 'card'));
    setCurrency(account?.currency ?? defaultCurrency);
    setInitial(account ? String(account.initialBalance).replace('.', ',') : '');
  }, [visible, account, defaultCurrency]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>
            {account ? t('accounts.editTitle') : t('accounts.newTitle')}
          </Text>

          <Text style={styles.label}>{t('accounts.name')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('accounts.namePlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={30}
          />

          <Text style={styles.label}>{t('accounts.icon')}</Text>
          <ScrollView style={{ maxHeight: 132 }} showsVerticalScrollIndicator={false}>
            <View style={styles.iconGrid}>
              {CATEGORY_ICONS.map((name) => (
                <Pressable
                  key={name}
                  onPress={() => setIcon(name)}
                  style={[styles.iconCell, name === icon && styles.iconCellActive]}
                >
                  <Icon name={name} size={22} color={name === icon ? colors.primaryHi : colors.textDim} />
                </Pressable>
              ))}
            </View>
          </ScrollView>

          <Text style={styles.label}>{t('accounts.currency')}</Text>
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

          <Text style={styles.label}>{t('accounts.initialBalance')}</Text>
          <TextInput
            value={initial}
            onChangeText={setInitial}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Button
            title={t('accounts.save')}
            onPress={() => {
              if (!name.trim()) return;
              onSave({
                name: name.trim(),
                icon,
                emoji: emoji || '💳',
                color: account?.color ?? '#4F46E5',
                currency,
                initialBalance: parseAmountInput(initial),
                archived: account?.archived ?? false,
              });
            }}
            disabled={!name.trim()}
            style={{ marginTop: spacing.lg }}
          />
          {onArchive ? (
            <Button
              title={account?.archived ? t('accounts.unarchive') : t('accounts.archive')}
              variant="ghost"
              onPress={onArchive}
              style={{ marginTop: spacing.sm, backgroundColor: colors.surfaceAlt }}
            />
          ) : null}
          {onDelete ? (
            <Button
              title={t('accounts.deleteAccount')}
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

function TransferModal({
  visible,
  accounts,
  rates,
  onClose,
  onSave,
}: {
  visible: boolean;
  accounts: Account[];
  rates: Record<string, number>;
  onClose: () => void;
  onSave: (payload: {
    fromAccountId: string;
    toAccountId: string;
    amountFrom: number;
    amountTo: number;
    date: string;
    note: string;
  }) => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  React.useEffect(() => {
    if (!visible) return;
    setFromId(accounts[0]?.id ?? '');
    setToId(accounts[1]?.id ?? accounts[0]?.id ?? '');
    setAmount('');
    setNote('');
  }, [visible, accounts]);

  const from = accounts.find((a) => a.id === fromId);
  const to = accounts.find((a) => a.id === toId);
  const amountFrom = parseAmountInput(amount);
  const converted =
    from && to && amountFrom > 0
      ? (amountFrom * (rates[from.currency] ?? 1)) / (rates[to.currency] ?? 1)
      : 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t('accounts.transferTitle')}</Text>

          <Text style={styles.label}>{t('accounts.from')}</Text>
          <View style={styles.chips}>
            {accounts.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setFromId(a.id)}
                style={[styles.chip, a.id === fromId && styles.chipActive]}
              >
                <Text style={[styles.chipText, a.id === fromId && styles.chipTextActive]}>
                  {a.emoji} {a.name}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{t('accounts.to')}</Text>
          <View style={styles.chips}>
            {accounts.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setToId(a.id)}
                style={[styles.chip, a.id === toId && styles.chipActive]}
              >
                <Text style={[styles.chipText, a.id === toId && styles.chipTextActive]}>
                  {a.emoji} {a.name}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{t('accounts.amountFrom')}</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          {to && from && from.currency !== to.currency && converted > 0 ? (
            <Text style={styles.converted}>
              {t('accounts.amountTo')}: {formatMoney(converted, { symbol: to.currency })}
            </Text>
          ) : null}

          <Text style={styles.label}>{t('accounts.note')}</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('accounts.notePlaceholder')}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Button
            title={t('accounts.save')}
            onPress={() => {
              if (!from || !to || from.id === to.id || amountFrom <= 0) return;
              onSave({
                fromAccountId: from.id,
                toAccountId: to.id,
                amountFrom,
                amountTo: converted > 0 ? converted : amountFrom,
                date: todayISO(),
                note: note.trim(),
              });
            }}
            disabled={!from || !to || from.id === to.id || amountFrom <= 0}
            style={{ marginTop: spacing.lg }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg },
  totalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  totalLabel: { color: colors.cardMuted, fontSize: 12 },
  totalValue: {
    color: colors.cardText,
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.8,
  },
  actionsRow: { flexDirection: 'row', marginBottom: spacing.lg },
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
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconCell: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCellActive: { borderColor: colors.primaryHi, backgroundColor: colors.primarySoft },
  avatarEmoji: { fontSize: 20 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  balance: { color: colors.text, fontSize: 15, fontWeight: '700', maxWidth: 150 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
  converted: { color: colors.textDim, fontSize: 12, marginTop: spacing.sm },
}));
