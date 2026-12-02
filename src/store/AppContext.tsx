import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { openRepository, type TxRepository } from '../db';
import { normalizeHex } from '../lib/accent';
import {
  debtCategoryFor,
  debtTransactionType,
  ensureDebtCategories,
  validatePayment,
} from '../lib/debts';
import { currentMonthKey, todayISO } from '../lib/date';
import { makeInitialData } from '../lib/defaults';
import { makeId } from '../lib/id';
import { buildDigestText, buildNeutralDigestText } from '../lib/digest';
import { formatMoney, roundMoney } from '../lib/money';
import { duePayments } from '../lib/subscriptions';
import { ensureWorkCategory } from '../lib/work';
import {
  cancelReminders,
  scheduleDailyReminder,
  scheduleDigestReminders,
  scheduleSubscriptionReminders,
} from '../lib/notifications';
import { applyAutoRates, fetchNbkRates, isRatesStale } from '../lib/rates';
import { applyRecurring } from '../lib/recurring';
import { getLanguage, pluralIndex, t } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import type {
  Account,
  AppData,
  Debt,
  Subscription,
  WorkDay,
  DebtPayment,
  Category,
  Goal,
  GoalContribution,
  RecurringRule,
  Settings,
  Transaction,
  Transfer,
} from '../types';
import {
  parseJson,
  sanitizeAccounts,
  sanitizeAppData,
  sanitizeBudgets,
  sanitizeCategories,
  sanitizeGoals,
  sanitizeRecurring,
  sanitizeSettings,
  sanitizeDebts,
  sanitizeSubscriptions,
  sanitizeTransfers,
  sanitizeWorkDays,
} from './sanitize';

const LEGACY_KEY = 'finance-tracker/v1';
const DATA_VERSION = 4;

const KV = {
  categories: 'categories',
  settings: 'settings',
  budgets: 'budgets',
  recurring: 'recurring',
  accounts: 'accounts',
  transfers: 'transfers',
  goals: 'goals',
  debts: 'debts',
  workDays: 'workDays',
  subscriptions: 'subscriptions',
} as const;

export interface ImportResult {
  imported: number;
  skipped: number;
  reassigned: number;
}

interface AppContextValue {
  data: AppData;
  ready: boolean;
  backend: 'sqlite' | 'memory' | null;
  /** Сообщение о сбое записи (показывается плашкой и само исчезает). */
  notice: string | null;
  dismissNotice: () => void;
  addTransaction: (input: Omit<Transaction, 'id' | 'createdAt'>) => string;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, 'id'>>) => void;
  deleteTransaction: (id: string) => void;
  addCategory: (input: Omit<Category, 'id'>) => void;
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void;
  deleteCategory: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setBudget: (categoryId: string, amount: number) => void;
  addRecurring: (input: Omit<RecurringRule, 'id' | 'lastAppliedMonth'>) => void;
  updateRecurring: (id: string, patch: Partial<Omit<RecurringRule, 'id'>>) => void;
  deleteRecurring: (id: string) => void;
  addAccount: (input: Omit<Account, 'id'>) => void;
  updateAccount: (id: string, patch: Partial<Omit<Account, 'id'>>) => void;
  deleteAccount: (id: string, reassignToId: string) => void;
  addTransfer: (input: Omit<Transfer, 'id' | 'createdAt'>) => void;
  deleteTransfer: (id: string) => void;
  addGoal: (input: Omit<Goal, 'id' | 'contributions'>) => void;
  updateGoal: (id: string, patch: Partial<Omit<Goal, 'id'>>) => void;
  deleteGoal: (id: string) => void;
  addGoalContribution: (goalId: string, input: Omit<GoalContribution, 'id' | 'createdAt'>) => void;
  deleteGoalContribution: (goalId: string, contributionId: string) => void;
  addDebt: (
    input: Omit<Debt, 'id' | 'payments' | 'createdAt' | 'reminderId'>,
    options?: { reflectAccountId?: string; reflectDate?: string },
  ) => string;
  updateDebt: (id: string, patch: Partial<Omit<Debt, 'id'>>) => void;
  deleteDebt: (id: string) => void;
  addDebtPayment: (
    debtId: string,
    input: {
      amount: number;
      date: string;
      note: string;
      accountId?: string;
      reflect: boolean;
    },
  ) => boolean;
  updateDebtPayment: (
    debtId: string,
    paymentId: string,
    patch: Partial<Omit<DebtPayment, 'id' | 'createdAt'>>,
  ) => void;
  deleteDebtPayment: (debtId: string, paymentId: string) => void;
  addWorkDay: (input: Omit<WorkDay, 'id' | 'createdAt'>) => string;
  updateWorkDay: (id: string, patch: Partial<Omit<WorkDay, 'id'>>) => void;
  deleteWorkDay: (id: string) => void;
  addSubscription: (input: Omit<Subscription, 'id' | 'createdAt'>) => string;
  updateSubscription: (id: string, patch: Partial<Omit<Subscription, 'id'>>) => void;
  deleteSubscription: (id: string) => void;
  /** Импорт бэкапа: данные проверяются, ошибки не ломают приложение. */
  importData: (raw: unknown) => ImportResult;
  /** Замена данных изнутри приложения (например, смена базовой валюты). */
  replaceData: (next: AppData) => void;
  resetData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Сообщение «добавлено N пропущенных операций» с правильной формой числа. */
function catchUpMessage(count: number): string {
  const keys = [
    'recurring.catchUpOne',
    'recurring.catchUpFew',
    'recurring.catchUpMany',
  ] as const;
  const index = Math.min(pluralIndex(getLanguage(), count), 2);
  return t(keys[index], { count });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { setAccent } = useTheme();
  const [data, setData] = useState<AppData>(() => makeInitialData());
  const [ready, setReady] = useState(false);
  const [backend, setBackend] = useState<'sqlite' | 'memory' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const repoRef = useRef<TxRepository | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const reportError = useCallback((message: string, err?: unknown) => {
    console.warn(message, err);
    setNotice(message);
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // Акцент из настроек сразу применяется к палитре (без перезапуска).
  // До завершения загрузки данных не трогаем палитру, чтобы не сбросить цвет.
  useEffect(() => {
    if (!ready) return;
    setAccent(data.settings.accentColor ? normalizeHex(data.settings.accentColor) : null);
  }, [ready, data.settings.accentColor, setAccent]);

  // Ежедневное напоминание: перепланируется при запуске и смене настроек.
  useEffect(() => {
    if (!ready) return;
    const { reminder } = data.settings;
    if (reminder.enabled) {
      scheduleDailyReminder(reminder.hour, reminder.minute).catch(() => undefined);
    } else {
      cancelReminders().catch(() => undefined);
    }
  }, [ready, data.settings.reminder]);

  // Ежедневная сводка: 7 уведомлений, первое — с цифрами за сегодня.
  useEffect(() => {
    if (!ready) return;
    const settings = data.settings;
    const digest = settings.digest ?? { enabled: false, hour: 21, minute: 0 };
    const timer = setTimeout(() => {
      if (!digest.enabled) {
        scheduleDigestReminders({
          enabled: false,
          hour: digest.hour,
          minute: digest.minute,
          todayText: '',
          neutralText: '',
        }).catch(() => undefined);
        return;
      }
      const today = todayISO();
      const baseCurrency = settings.currencies.find(
        (c) => c.code === settings.baseCurrency,
      );
      const toBase = (tx: Transaction) => tx.amount * (tx.rate > 0 ? tx.rate : 1);
      const todays = data.transactions.filter((tx) => tx.date === today);
      const expenses = todays
        .filter((tx) => tx.type === 'expense')
        .reduce((sum, tx) => sum + toBase(tx), 0);
      const incomes = todays
        .filter((tx) => tx.type === 'income')
        .reduce((sum, tx) => sum + toBase(tx), 0);

      const month = currentMonthKey();
      const budgetIds = Object.keys(data.budgets);
      let budgetLeft: number | null = null;
      if (budgetIds.length > 0) {
        const limits = budgetIds.reduce((sum, id) => sum + data.budgets[id], 0);
        const spent = data.transactions
          .filter(
            (tx) =>
              tx.type === 'expense' &&
              budgetIds.includes(tx.categoryId) &&
              tx.date.startsWith(`${month}-`),
          )
          .reduce((sum, tx) => sum + toBase(tx), 0);
        budgetLeft = limits - spent;
      }

      const todayText = buildDigestText(
        {
          expenses,
          incomes,
          budgetLeft,
          hasRecords: todays.length > 0,
          currency: { symbol: baseCurrency?.symbol ?? settings.baseCurrency },
        },
        { format: (amount, currency) => formatMoney(amount, currency), t },
      );

      scheduleDigestReminders({
        enabled: true,
        hour: digest.hour,
        minute: digest.minute,
        todayText,
        neutralText: buildNeutralDigestText({ t }),
      }).catch(() => undefined);
    }, 2500);
    return () => clearTimeout(timer);
  }, [
    ready,
    data.settings.digest,
    data.settings.baseCurrency,
    data.settings.currencies,
    data.transactions,
    data.budgets,
    t,
  ]);

  // Напоминания подписок за 7/3 дня: пересоздаются при изменениях и запуске.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      for (const subscription of data.subscriptions) {
        const currency = data.settings.currencies.find(
          (c) => c.code === subscription.currency,
        );
        scheduleSubscriptionReminders(
          subscription,
          formatMoney(subscription.amount, currency),
        ).catch(() => undefined);
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [ready, data.subscriptions, data.settings.currencies]);

  // Подписки: создаём операции за наступившие платежи (догон, без дублей).
  useEffect(() => {
    if (!ready) return;
    if (!data.subscriptions.some((s) => s.active)) return;
    const timer = setTimeout(() => {
      const today = todayISO();
      setData((prev) => {
        const created: Transaction[] = [];
        const subscriptions = prev.subscriptions.map((subscription) => {
          const due = duePayments(subscription, today, subscription.lastAppliedDate);
          if (due.dates.length === 0) return subscription;
          const currency = prev.settings.currencies.find(
            (c) => c.code === subscription.currency,
          );
          for (const date of due.dates) {
            created.push({
              id: makeId(),
              type: 'expense',
              amount: subscription.amount,
              currency: subscription.currency,
              rate: currency && currency.rate > 0 ? currency.rate : 1,
              categoryId: subscription.categoryId,
              accountId: subscription.accountId ?? prev.accounts[0]?.id ?? 'main',
              date,
              note: subscription.name,
              createdAt: Date.now(),
            });
          }
          return {
            ...subscription,
            lastAppliedDate: due.lastApplied ?? subscription.lastAppliedDate,
          };
        });
        if (created.length === 0) return prev;
        for (const tx of created) {
          repoRef.current
            ?.insert(tx)
            .catch((err) =>
              console.warn('Не удалось сохранить платёж подписки:', err),
            );
        }
        return {
          ...prev,
          subscriptions,
          transactions: [...created, ...prev.transactions],
        };
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [ready, data.subscriptions]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Пишет небольшие справочники в KV; вызывается по таймеру и при уходе в фон. */
  const flushKv = useCallback(
    (snapshot: AppData) => {
      const repo = repoRef.current;
      if (!repo) return;
      Promise.all([
        repo.setKv(KV.categories, JSON.stringify(snapshot.categories)),
        repo.setKv(KV.settings, JSON.stringify(snapshot.settings)),
        repo.setKv(KV.budgets, JSON.stringify(snapshot.budgets)),
        repo.setKv(KV.recurring, JSON.stringify(snapshot.recurring)),
        repo.setKv(KV.accounts, JSON.stringify(snapshot.accounts)),
        repo.setKv(KV.transfers, JSON.stringify(snapshot.transfers)),
        repo.setKv(KV.goals, JSON.stringify(snapshot.goals)),
        repo.setKv(KV.debts, JSON.stringify(snapshot.debts)),
        repo.setKv(KV.workDays, JSON.stringify(snapshot.workDays)),
        repo.setKv(KV.subscriptions, JSON.stringify(snapshot.subscriptions)),
      ]).catch((err) => reportError('Не удалось сохранить настройки', err));
    },
    [reportError],
  );

  useEffect(() => {
    let alive = true;

    (async () => {
      const { repo, transactions, backend: kind } = await openRepository();
      repoRef.current = repo;

      const [
        catsRaw,
        settingsRaw,
        budgetsRaw,
        recurringRaw,
        accountsRaw,
        transfersRaw,
        goalsRaw,
        debtsRaw,
        workRaw,
        subsRaw,
      ] =
        await Promise.all([
          repo.getKv(KV.categories),
          repo.getKv(KV.settings),
          repo.getKv(KV.budgets),
          repo.getKv(KV.recurring),
          repo.getKv(KV.accounts),
          repo.getKv(KV.transfers),
          repo.getKv(KV.goals),
          repo.getKv(KV.debts),
          repo.getKv(KV.workDays),
          repo.getKv(KV.subscriptions),
        ]);

      const base = makeInitialData();
      let txs = transactions;
      let categories = ensureWorkCategory(
        ensureDebtCategories(sanitizeCategories(parseJson(catsRaw), base.categories)),
      );
      let settings = sanitizeSettings(parseJson(settingsRaw), base.settings);
      let budgets = sanitizeBudgets(parseJson(budgetsRaw));
      let recurring = sanitizeRecurring(parseJson(recurringRaw));
      // Старым правилам без known-месяца создания не даём догонять историю:
      // считаем, что они созданы сейчас (иначе появились бы десятки фейковых операций).
      recurring = recurring.map((rule) =>
        rule.createdMonth || rule.lastAppliedMonth
          ? rule
          : { ...rule, createdMonth: currentMonthKey() },
      );
      const accounts = sanitizeAccounts(parseJson(accountsRaw), settings.baseCurrency);
      const accountIds = new Set(accounts.map((a) => a.id));
      txs = txs.map((tx) =>
        tx.accountId && accountIds.has(tx.accountId) ? tx : { ...tx, accountId: accounts[0].id },
      );
      const transfers = sanitizeTransfers(parseJson(transfersRaw), accountIds);
      const goals = sanitizeGoals(parseJson(goalsRaw), accountIds);
      const debts = sanitizeDebts(parseJson(debtsRaw), accountIds);
      const workDays = sanitizeWorkDays(parseJson(workRaw), accountIds);
      const subscriptions = sanitizeSubscriptions(
        parseJson(subsRaw),
        new Set(categories.map((c) => c.id)),
        accountIds,
      );

      // Одноразовая миграция из старого формата (JSON в AsyncStorage).
      if (txs.length === 0) {
        try {
          const legacyRaw = await AsyncStorage.getItem(LEGACY_KEY);
          if (legacyRaw) {
            const cleaned = sanitizeAppData(parseJson(legacyRaw));
            if (cleaned.data.transactions.length > 0) {
              txs = cleaned.data.transactions;
              categories = cleaned.data.categories;
              settings = cleaned.data.settings;
              await repo.replaceAll(txs);
              await repo.setKv(KV.categories, JSON.stringify(categories));
              await repo.setKv(KV.settings, JSON.stringify(settings));
            }
            // Старый JSON удаляем, чтобы сброс данных не «воскрешал» операции.
            await AsyncStorage.removeItem(LEGACY_KEY);
          }
        } catch (err) {
          console.warn('Не удалось перенести старые данные:', err);
        }
      }

      // Повторяющиеся операции: догоняем все пропущенные месяцы.
      const applied = applyRecurring(recurring);
      if (applied.created.length > 0) {
        recurring = applied.rules;
        for (const tx of applied.created) {
          await repo.insert(tx);
        }
        txs = [...applied.created, ...txs];
        await repo.setKv(KV.recurring, JSON.stringify(recurring));
        setNotice(catchUpMessage(applied.created.length));
      }

      if (!alive) return;
      setData({
        version: DATA_VERSION,
        transactions: txs,
        categories,
        settings,
        budgets,
        recurring,
        accounts,
        transfers,
        goals,
        debts,
        workDays,
        subscriptions,
      });
      setBackend(kind);
      setReady(true);
    })().catch((err) => {
      console.warn('Не удалось открыть хранилище:', err);
      if (alive) {
        setReady(true);
        setNotice('Не удалось открыть хранилище. Изменения могут не сохраниться.');
      }
    });

    return () => {
      alive = false;
    };
  }, []);

  // Курсы подтягиваем из интернета один раз при запуске, если они устарели.
  const ratesChecked = useRef(false);
  useEffect(() => {
    if (!ready || ratesChecked.current) return;
    ratesChecked.current = true;
    const settings = dataRef.current.settings;
    if (!isRatesStale(settings.ratesUpdatedAt)) return;

    let alive = true;
    (async () => {
      try {
        const snapshot = await fetchNbkRates(settings.baseCurrency);
        if (!alive) return;
        const current = dataRef.current.settings;
        if (current.baseCurrency !== settings.baseCurrency) return;
        setData((prev) => {
          const applied = applyAutoRates(
            prev.settings.currencies,
            snapshot.rates,
            prev.settings.baseCurrency,
            { source: snapshot.source, date: snapshot.date },
          );
          return {
            ...prev,
            settings: {
              ...prev.settings,
              currencies: applied.currencies,
              ratesUpdatedAt: new Date().toISOString(),
              ratesSource: applied.meta.source,
              ratesDate: applied.meta.date,
            },
          };
        });
      } catch (err) {
        console.warn('Не удалось обновить курсы автоматически:', err);
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready]);

  // Справочники и настройки — небольшие, пишем с задержкой…
  useEffect(() => {
    if (!ready || !repoRef.current) return;
    const timer = setTimeout(() => flushKv(dataRef.current), 300);
    return () => clearTimeout(timer);
  }, [ready, data.categories, data.settings, data.budgets, data.recurring, data.accounts, data.transfers, data.goals, data.debts, data.workDays, data.subscriptions, flushKv]);

  // …но при уходе в фон дописываем сразу, чтобы не потерять правку.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flushKv(dataRef.current);
    });
    return () => subscription.remove();
  }, [flushKv]);

  const addTransaction = useCallback(
    (input: Omit<Transaction, 'id' | 'createdAt'>) => {
      const tx: Transaction = {
        ...input,
        amount: roundMoney(input.amount),
        accountId:
          input.accountId ?? dataRef.current.accounts[0]?.id ?? 'main',
        id: makeId(),
        createdAt: Date.now(),
      };
      setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
      repoRef.current
        ?.insert(tx)
        .catch((err) => reportError('Не удалось сохранить операцию', err));
      return tx.id;
    },
    [reportError],
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id'>>) => {
      const safePatch =
        typeof patch.amount === 'number' ? { ...patch, amount: roundMoney(patch.amount) } : patch;
      const current = dataRef.current.transactions.find((t) => t.id === id);
      if (current) {
        repoRef.current
          ?.update({ ...current, ...safePatch })
          .catch((err) => reportError('Не удалось сохранить изменения', err));
      }
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, ...safePatch } : t,
        ),
      }));
    },
    [reportError],
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      repoRef.current
        ?.remove(id)
        .catch((err) => reportError('Не удалось удалить операцию', err));
    },
    [reportError],
  );

  const addCategory = useCallback((input: Omit<Category, 'id'>) => {
    setData((prev) => ({
      ...prev,
      categories: [...prev.categories, { ...input, id: makeId() }],
    }));
  }, []);

  const updateCategory = useCallback((id: string, patch: Partial<Omit<Category, 'id'>>) => {
    setData((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteCategory = useCallback(
    (id: string) => {
      const prev = dataRef.current;
      const removed = prev.categories.find((c) => c.id === id);
      const fallback =
        removed?.type === 'income'
          ? prev.categories.find((c) => c.type === 'income' && c.id !== id)
          : prev.categories.find((c) => c.type === 'expense' && c.id !== id);

      setData((p) => {
        const budgets = { ...p.budgets };
        delete budgets[id];
        return {
          ...p,
          budgets,
          // Правила регулярных операций тоже не должны ссылаться на удалённую категорию.
          recurring: p.recurring.map((r) =>
            r.categoryId === id && fallback ? { ...r, categoryId: fallback.id } : r,
          ),
          categories: p.categories.filter((c) => c.id !== id),
          transactions: fallback
            ? p.transactions.map((t) =>
                t.categoryId === id ? { ...t, categoryId: fallback.id } : t,
              )
            : p.transactions,
        };
      });

      if (fallback) {
        // Важно: переносим не только в памяти, но и в SQLite.
        repoRef.current
          ?.reassignCategory(id, fallback.id)
          .catch((err) => reportError('Не удалось перенести операции категории', err));
      }
    },
    [reportError],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const setBudget = useCallback((categoryId: string, amount: number) => {
    const value = roundMoney(amount);
    setData((prev) => {
      const budgets = { ...prev.budgets };
      if (value > 0) budgets[categoryId] = value;
      else delete budgets[categoryId];
      return { ...prev, budgets };
    });
  }, []);

  const addRecurring = useCallback(
    (input: Omit<RecurringRule, 'id' | 'lastAppliedMonth'>) => {
      const rule: RecurringRule = {
        ...input,
        id: makeId(),
        lastAppliedMonth: null,
        createdMonth: input.createdMonth ?? currentMonthKey(),
      };
      setData((prev) => ({ ...prev, recurring: [rule, ...prev.recurring] }));
    },
    [],
  );

  const updateRecurring = useCallback(
    (id: string, patch: Partial<Omit<RecurringRule, 'id'>>) => {
      setData((prev) => ({
        ...prev,
        recurring: prev.recurring.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
    },
    [],
  );

  const deleteRecurring = useCallback((id: string) => {
    setData((prev) => ({ ...prev, recurring: prev.recurring.filter((r) => r.id !== id) }));
  }, []);

  const addAccount = useCallback((input: Omit<Account, 'id'>) => {
    setData((prev) => ({
      ...prev,
      accounts: [...prev.accounts, { ...input, id: makeId() }],
    }));
  }, []);

  const updateAccount = useCallback((id: string, patch: Partial<Omit<Account, 'id'>>) => {
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }, []);

  const deleteAccount = useCallback((id: string, reassignToId: string) => {
    setData((prev) => {
      const fallback = prev.accounts.find((a) => a.id === reassignToId && a.id !== id);
      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
        transactions: fallback
          ? prev.transactions.map((t) =>
              (t.accountId ?? 'main') === id ? { ...t, accountId: fallback.id } : t,
            )
          : prev.transactions,
        transfers: prev.transfers.filter(
          (t) => t.fromAccountId !== id && t.toAccountId !== id,
        ),
        goals: prev.goals.map((g) => ({
          ...g,
          contributions: g.contributions.map((c) =>
            c.accountId === id
              ? { ...c, accountId: fallback ? fallback.id : undefined }
              : c,
          ),
        })),
      };
    });
  }, []);

  const addTransfer = useCallback((input: Omit<Transfer, 'id' | 'createdAt'>) => {
    const transfer: Transfer = { ...input, id: makeId(), createdAt: Date.now() };
    setData((prev) => ({ ...prev, transfers: [transfer, ...prev.transfers] }));
  }, []);

  const deleteTransfer = useCallback((id: string) => {
    setData((prev) => ({ ...prev, transfers: prev.transfers.filter((t) => t.id !== id) }));
  }, []);

  const addGoal = useCallback((input: Omit<Goal, 'id' | 'contributions'>) => {
    const goal: Goal = {
      ...input,
      targetAmount: roundMoney(input.targetAmount),
      id: makeId(),
      contributions: [],
    };
    setData((prev) => ({ ...prev, goals: [...prev.goals, goal] }));
  }, []);

  const updateGoal = useCallback((id: string, patch: Partial<Omit<Goal, 'id'>>) => {
    const safePatch =
      typeof patch.targetAmount === 'number'
        ? { ...patch, targetAmount: roundMoney(patch.targetAmount) }
        : patch;
    setData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, ...safePatch } : g)),
    }));
  }, []);

  const deleteGoal = useCallback((id: string) => {
    setData((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
  }, []);

  const addGoalContribution = useCallback(
    (goalId: string, input: Omit<GoalContribution, 'id' | 'createdAt'>) => {
      const amount = roundMoney(input.amount);
      if (!Number.isFinite(amount) || amount === 0) return;
      const contribution: GoalContribution = {
        ...input,
        amount,
        id: makeId(),
        createdAt: Date.now(),
      };
      setData((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, contributions: [contribution, ...g.contributions] }
            : g,
        ),
      }));
    },
    [],
  );

  const deleteGoalContribution = useCallback((goalId: string, contributionId: string) => {
    setData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              contributions: g.contributions.filter((c) => c.id !== contributionId),
            }
          : g,
      ),
    }));
  }, []);

  const addDebt = useCallback(
    (
      input: Omit<Debt, 'id' | 'payments' | 'createdAt' | 'reminderId'>,
      options?: { reflectAccountId?: string; reflectDate?: string },
    ) => {
      const debt: Debt = {
        ...input,
        amount: roundMoney(input.amount),
        id: makeId(),
        payments: [],
        createdAt: Date.now(),
      };

      let tx: Transaction | null = null;
      if (options?.reflectAccountId) {
        const settings = dataRef.current.settings;
        const rate = settings.currencies.find((c) => c.code === debt.currency)?.rate ?? 1;
        const type = debtTransactionType(debt.direction, 'issue');
        tx = {
          id: makeId(),
          type,
          amount: debt.amount,
          currency: debt.currency,
          rate: rate > 0 ? rate : 1,
          categoryId: debtCategoryFor(type),
          accountId: options.reflectAccountId,
          date: options.reflectDate ?? todayISO(),
          note: debt.person,
          createdAt: Date.now(),
        };
      }

      setData((prev) => ({
        ...prev,
        debts: [debt, ...prev.debts],
        transactions: tx ? [tx as Transaction, ...prev.transactions] : prev.transactions,
      }));
      if (tx) {
        repoRef.current
          ?.insert(tx)
          .catch((err) => reportError('Не удалось сохранить операцию', err));
      }
      return debt.id;
    },
    [reportError],
  );

  const updateDebt = useCallback((id: string, patch: Partial<Omit<Debt, 'id'>>) => {
    const safePatch =
      typeof patch.amount === 'number'
        ? { ...patch, amount: roundMoney(patch.amount) }
        : patch;
    setData((prev) => ({
      ...prev,
      debts: prev.debts.map((d) => (d.id === id ? { ...d, ...safePatch } : d)),
    }));
  }, []);

  const deleteDebt = useCallback((id: string) => {
    setData((prev) => ({ ...prev, debts: prev.debts.filter((d) => d.id !== id) }));
  }, []);

  const addDebtPayment = useCallback(
    (
      debtId: string,
      input: {
        amount: number;
        date: string;
        note: string;
        accountId?: string;
        reflect: boolean;
      },
    ) => {
      const debt = dataRef.current.debts.find((d) => d.id === debtId);
      if (!debt) return false;
      const amount = roundMoney(input.amount);
      if (validatePayment(debt, amount) !== 'ok') return false;

      const payment: DebtPayment = {
        id: makeId(),
        amount,
        date: input.date,
        note: input.note,
        accountId: input.reflect ? input.accountId : undefined,
        createdAt: Date.now(),
      };

      let tx: Transaction | null = null;
      if (input.reflect && input.accountId) {
        const settings = dataRef.current.settings;
        const rate = settings.currencies.find((c) => c.code === debt.currency)?.rate ?? 1;
        const type = debtTransactionType(debt.direction, 'payment');
        tx = {
          id: makeId(),
          type,
          amount,
          currency: debt.currency,
          rate: rate > 0 ? rate : 1,
          categoryId: debtCategoryFor(type),
          accountId: input.accountId,
          date: input.date,
          note: debt.person,
          createdAt: Date.now(),
        };
        payment.transactionId = tx.id;
      }

      setData((prev) => ({
        ...prev,
        debts: prev.debts.map((d) =>
          d.id === debtId ? { ...d, payments: [...d.payments, payment] } : d,
        ),
        transactions: tx ? [tx as Transaction, ...prev.transactions] : prev.transactions,
      }));
      if (tx) {
        repoRef.current
          ?.insert(tx)
          .catch((err) => reportError('Не удалось сохранить операцию', err));
      }
      return true;
    },
    [reportError],
  );

  const updateDebtPayment = useCallback(
    (
      debtId: string,
      paymentId: string,
      patch: Partial<Omit<DebtPayment, 'id' | 'createdAt'>>,
    ) => {
      const safePatch =
        typeof patch.amount === 'number'
          ? { ...patch, amount: roundMoney(patch.amount) }
          : patch;
      setData((prev) => ({
        ...prev,
        debts: prev.debts.map((debt) =>
          debt.id === debtId
            ? {
                ...debt,
                payments: debt.payments.map((payment) =>
                  payment.id === paymentId ? { ...payment, ...safePatch } : payment,
                ),
              }
            : debt,
        ),
      }));
    },
    [],
  );

  const deleteDebtPayment = useCallback((debtId: string, paymentId: string) => {
    const debt = dataRef.current.debts.find((d) => d.id === debtId);
    const payment = debt?.payments.find((p) => p.id === paymentId);
    setData((prev) => ({
      ...prev,
      debts: prev.debts.map((d) =>
        d.id === debtId
          ? { ...d, payments: d.payments.filter((p) => p.id !== paymentId) }
          : d,
      ),
      transactions: payment?.transactionId
        ? prev.transactions.filter((tx) => tx.id !== payment.transactionId)
        : prev.transactions,
    }));
    if (payment?.transactionId) {
      repoRef.current
        ?.remove(payment.transactionId)
        .catch((err) => reportError('Не удалось удалить операцию', err));
    }
  }, [reportError]);

  const addWorkDay = useCallback((input: Omit<WorkDay, 'id' | 'createdAt'>) => {
    const day: WorkDay = { ...input, id: makeId(), createdAt: Date.now() };
    setData((prev) => ({ ...prev, workDays: [day, ...prev.workDays] }));
    return day.id;
  }, []);

  const updateWorkDay = useCallback((id: string, patch: Partial<Omit<WorkDay, 'id'>>) => {
    setData((prev) => ({
      ...prev,
      workDays: prev.workDays.map((day) => (day.id === id ? { ...day, ...patch } : day)),
    }));
  }, []);

  const deleteWorkDay = useCallback((id: string) => {
    setData((prev) => ({ ...prev, workDays: prev.workDays.filter((day) => day.id !== id) }));
  }, []);

  const addSubscription = useCallback(
    (input: Omit<Subscription, 'id' | 'createdAt'>) => {
      const subscription: Subscription = {
        ...input,
        amount: roundMoney(input.amount),
        id: makeId(),
        createdAt: Date.now(),
      };
      setData((prev) => ({ ...prev, subscriptions: [subscription, ...prev.subscriptions] }));
      return subscription.id;
    },
    [],
  );

  const updateSubscription = useCallback(
    (id: string, patch: Partial<Omit<Subscription, 'id'>>) => {
      const safePatch =
        typeof patch.amount === 'number'
          ? { ...patch, amount: roundMoney(patch.amount) }
          : patch;
      setData((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) =>
          s.id === id ? { ...s, ...safePatch } : s,
        ),
      }));
    },
    [],
  );

  const deleteSubscription = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.id !== id),
    }));
  }, []);

  const importData = useCallback(
    (raw: unknown): ImportResult => {
      const cleaned = sanitizeAppData(raw);
      setData(cleaned.data);
      const repo = repoRef.current;
      if (repo) {
        repo
          .replaceAll(cleaned.data.transactions)
          .then(() => flushKv(cleaned.data))
          .catch((err) => reportError('Импорт не сохранился в базу', err));
      }
      return {
        imported: cleaned.data.transactions.length,
        skipped: cleaned.skipped,
        reassigned: cleaned.reassigned,
      };
    },
    [flushKv, reportError],
  );

  const replaceData = useCallback(
    (next: AppData) => {
      const cleaned = sanitizeAppData(next);
      setData(cleaned.data);
      const repo = repoRef.current;
      if (repo) {
        repo
          .replaceAll(cleaned.data.transactions)
          .then(() => flushKv(cleaned.data))
          .catch((err) => reportError('Не удалось сохранить изменения', err));
      }
    },
    [flushKv, reportError],
  );

  const resetData = useCallback(() => {
    const fresh = makeInitialData();
    setData(fresh);
    const repo = repoRef.current;
    if (repo) {
      repo
        .replaceAll([])
        .then(() => flushKv(fresh))
        .catch((err) => reportError('Не удалось очистить базу', err));
    }
  }, [flushKv, reportError]);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      ready,
      backend,
      notice,
      dismissNotice,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addCategory,
      updateCategory,
      deleteCategory,
      updateSettings,
      setBudget,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransfer,
      deleteTransfer,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalContribution,
      deleteGoalContribution,
      addDebt,
      updateDebt,
      deleteDebt,
      addDebtPayment,
      deleteDebtPayment,
      updateDebtPayment,
      addWorkDay,
      updateWorkDay,
      deleteWorkDay,
      addSubscription,
      updateSubscription,
      deleteSubscription,
      importData,
      replaceData,
      resetData,
    }),
    [
      data,
      ready,
      backend,
      notice,
      dismissNotice,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addCategory,
      updateCategory,
      deleteCategory,
      updateSettings,
      setBudget,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransfer,
      deleteTransfer,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalContribution,
      deleteGoalContribution,
      addDebt,
      updateDebt,
      deleteDebt,
      addDebtPayment,
      deleteDebtPayment,
      updateDebtPayment,
      addWorkDay,
      updateWorkDay,
      deleteWorkDay,
      addSubscription,
      updateSubscription,
      deleteSubscription,
      importData,
      replaceData,
      resetData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp должен использоваться внутри AppProvider');
  return ctx;
}

/** Только действия — удобно для компонентов, которым не нужны данные. */
export function useAppActions(): Omit<AppContextValue, 'data' | 'ready' | 'backend' | 'notice'> {
  const {
    dismissNotice,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    deleteCategory,
    updateSettings,
    setBudget,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    addAccount,
    updateAccount,
    deleteAccount,
    addTransfer,
    deleteTransfer,
    addGoal,
    updateGoal,
    deleteGoal,
    addGoalContribution,
    deleteGoalContribution,
    addDebt,
    updateDebt,
    deleteDebt,
    addDebtPayment,
    deleteDebtPayment,
    updateDebtPayment,
    addWorkDay,
    updateWorkDay,
    deleteWorkDay,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    importData,
    replaceData,
    resetData,
  } = useApp();
  return {
    dismissNotice,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    deleteCategory,
    updateSettings,
    setBudget,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    addAccount,
    updateAccount,
    deleteAccount,
    addTransfer,
    deleteTransfer,
    addGoal,
    updateGoal,
    deleteGoal,
    addGoalContribution,
    deleteGoalContribution,
    addDebt,
    updateDebt,
    deleteDebt,
    addDebtPayment,
    deleteDebtPayment,
    updateDebtPayment,
    addWorkDay,
    updateWorkDay,
    deleteWorkDay,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    importData,
    replaceData,
    resetData,
  };
}
