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

import { openRepository, type TxRepository } from '../db';
import { makeInitialData } from '../lib/defaults';
import { makeId } from '../lib/id';
import { isRatesStale, mergeRates, fetchRates } from '../lib/rates';
import { applyRecurring } from '../lib/recurring';
import type {
  AppData,
  Category,
  RecurringRule,
  Settings,
  Transaction,
} from '../types';

const LEGACY_KEY = 'finance-tracker/v1';
const DATA_VERSION = 2;

const KV = {
  categories: 'categories',
  settings: 'settings',
  budgets: 'budgets',
  recurring: 'recurring',
} as const;

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function sanitizeCategories(raw: unknown, fallback: Category[]): Category[] {
  if (!Array.isArray(raw)) return fallback;
  const list = raw.filter(
    (c): c is Category =>
      !!c && typeof c === 'object' && typeof (c as Category).id === 'string' && typeof (c as Category).name === 'string',
  );
  return list.length > 0 ? list : fallback;
}

function sanitizeSettings(raw: unknown, fallback: Settings): Settings {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<Settings>;
  return {
    ...fallback,
    ...obj,
    reminder: { ...fallback.reminder, ...(obj.reminder ?? {}) },
    currencies:
      Array.isArray(obj.currencies) && obj.currencies.length > 0
        ? obj.currencies
        : fallback.currencies,
  };
}

function sanitizeBudgets(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && value > 0) result[key] = value;
  }
  return result;
}

function sanitizeRecurring(raw: unknown): RecurringRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is RecurringRule =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as RecurringRule).id === 'string' &&
      typeof (r as RecurringRule).amount === 'number' &&
      typeof (r as RecurringRule).dayOfMonth === 'number',
  );
}

function normalizeTx(raw: unknown): Transaction | null {
  const t = raw as Transaction | null;
  if (!t || typeof t.id !== 'string' || typeof t.amount !== 'number') return null;
  if (t.type !== 'expense' && t.type !== 'income') return null;
  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    currency: t.currency ?? 'KZT',
    rate: typeof t.rate === 'number' ? t.rate : 1,
    categoryId: t.categoryId,
    date: t.date,
    note: t.note ?? '',
    createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
  };
}

interface AppContextValue {
  data: AppData;
  ready: boolean;
  backend: 'sqlite' | 'memory' | null;
  addTransaction: (input: Omit<Transaction, 'id' | 'createdAt'>) => void;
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
  replaceData: (next: AppData) => void;
  resetData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => makeInitialData());
  const [ready, setReady] = useState(false);
  const [backend, setBackend] = useState<'sqlite' | 'memory' | null>(null);
  const repoRef = useRef<TxRepository | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    let alive = true;

    (async () => {
      const { repo, transactions, backend: kind } = await openRepository();
      repoRef.current = repo;

      const [catsRaw, settingsRaw, budgetsRaw, recurringRaw] = await Promise.all([
        repo.getKv(KV.categories),
        repo.getKv(KV.settings),
        repo.getKv(KV.budgets),
        repo.getKv(KV.recurring),
      ]);

      const base = makeInitialData();
      let txs = transactions;
      let categories = sanitizeCategories(parseJson(catsRaw), base.categories);
      let settings = sanitizeSettings(parseJson(settingsRaw), base.settings);
      let budgets = sanitizeBudgets(parseJson(budgetsRaw));
      let recurring = sanitizeRecurring(parseJson(recurringRaw));

      // Одноразовая миграция данных из старого формата (JSON в AsyncStorage).
      if (txs.length === 0) {
        try {
          const legacyRaw = await AsyncStorage.getItem(LEGACY_KEY);
          const legacy = parseJson(legacyRaw) as
            | { transactions?: unknown; categories?: unknown; settings?: unknown }
            | null;
          const migrated = Array.isArray(legacy?.transactions)
            ? (legacy!.transactions as unknown[]).map(normalizeTx).filter((t): t is Transaction => !!t)
            : [];
          if (migrated.length > 0) {
            txs = migrated;
            categories = sanitizeCategories(legacy?.categories, categories);
            settings = sanitizeSettings(legacy?.settings, settings);
            await repo.replaceAll(txs);
            await repo.setKv(KV.categories, JSON.stringify(categories));
            await repo.setKv(KV.settings, JSON.stringify(settings));
            // Старый JSON удаляем, иначе после сброса данных он «воскресит» операции.
            await AsyncStorage.removeItem(LEGACY_KEY);
          }
        } catch (err) {
          console.warn('Не удалось перенести старые данные:', err);
        }
      }

      // Повторяющиеся операции за текущий месяц.
      const applied = applyRecurring(recurring);
      if (applied.created.length > 0) {
        recurring = applied.rules;
        for (const tx of applied.created) {
          await repo.insert(tx);
        }
        txs = [...applied.created, ...txs];
        await repo.setKv(KV.recurring, JSON.stringify(recurring));
      }

      if (!alive) return;
      setData({
        version: DATA_VERSION,
        transactions: txs,
        categories,
        settings,
        budgets,
        recurring,
      });
      setBackend(kind);
      setReady(true);
    })().catch((err) => {
      console.warn('Не удалось открыть хранилище:', err);
      if (alive) setReady(true);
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
        const snapshot = await fetchRates(settings.baseCurrency);
        if (!alive) return;
        const current = dataRef.current.settings;
        if (current.baseCurrency !== snapshot.base) return;
        setData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            currencies: mergeRates(prev.settings.currencies, snapshot),
            ratesUpdatedAt: snapshot.updatedAt,
          },
        }));
      } catch (err) {
        console.warn('Не удалось обновить курсы автоматически:', err);
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready]);

  // Справочники и настройки — небольшие, их пишем в KV с задержкой.
  useEffect(() => {
    if (!ready || !repoRef.current) return;
    const repo = repoRef.current;
    const timer = setTimeout(() => {
      repo.setKv(KV.categories, JSON.stringify(data.categories)).catch(() => undefined);
      repo.setKv(KV.settings, JSON.stringify(data.settings)).catch(() => undefined);
      repo.setKv(KV.budgets, JSON.stringify(data.budgets)).catch(() => undefined);
      repo.setKv(KV.recurring, JSON.stringify(data.recurring)).catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [ready, data.categories, data.settings, data.budgets, data.recurring]);

  const addTransaction = useCallback((input: Omit<Transaction, 'id' | 'createdAt'>) => {
    const tx: Transaction = { ...input, id: makeId(), createdAt: Date.now() };
    setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
    repoRef.current?.insert(tx).catch((err) => console.warn('Не удалось сохранить:', err));
  }, []);

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id'>>) => {
      const current = dataRef.current.transactions.find((t) => t.id === id);
      if (current) {
        repoRef.current?.update({ ...current, ...patch }).catch(() => undefined);
      }
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [],
  );

  const deleteTransaction = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    repoRef.current?.remove(id).catch(() => undefined);
  }, []);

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

  const deleteCategory = useCallback((id: string) => {
    setData((prev) => {
      const fallbackExpense = prev.categories.find(
        (c) => c.type === 'expense' && c.id !== id,
      );
      const fallbackIncome = prev.categories.find(
        (c) => c.type === 'income' && c.id !== id,
      );
      const budgets = { ...prev.budgets };
      delete budgets[id];
      return {
        ...prev,
        budgets,
        categories: prev.categories.filter((c) => c.id !== id),
        transactions: prev.transactions.map((t) => {
          if (t.categoryId !== id) return t;
          const fallback = t.type === 'income' ? fallbackIncome : fallbackExpense;
          return fallback ? { ...t, categoryId: fallback.id } : t;
        }),
      };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const setBudget = useCallback((categoryId: string, amount: number) => {
    setData((prev) => {
      const budgets = { ...prev.budgets };
      if (amount > 0) budgets[categoryId] = amount;
      else delete budgets[categoryId];
      return { ...prev, budgets };
    });
  }, []);

  const addRecurring = useCallback(
    (input: Omit<RecurringRule, 'id' | 'lastAppliedMonth'>) => {
      const rule: RecurringRule = { ...input, id: makeId(), lastAppliedMonth: null };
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

  const replaceData = useCallback((next: AppData) => {
    const base = makeInitialData();
    const cleaned: AppData = {
      version: DATA_VERSION,
      transactions: next.transactions,
      categories: sanitizeCategories(next.categories, base.categories),
      settings: sanitizeSettings(next.settings, base.settings),
      budgets: sanitizeBudgets(next.budgets),
      recurring: sanitizeRecurring(next.recurring),
    };
    setData(cleaned);
    const repo = repoRef.current;
    if (repo) {
      repo.replaceAll(cleaned.transactions).catch(() => undefined);
      repo.setKv(KV.categories, JSON.stringify(cleaned.categories)).catch(() => undefined);
      repo.setKv(KV.settings, JSON.stringify(cleaned.settings)).catch(() => undefined);
      repo.setKv(KV.budgets, JSON.stringify(cleaned.budgets)).catch(() => undefined);
      repo.setKv(KV.recurring, JSON.stringify(cleaned.recurring)).catch(() => undefined);
    }
  }, []);

  const resetData = useCallback(() => {
    const fresh = makeInitialData();
    setData(fresh);
    const repo = repoRef.current;
    if (repo) {
      repo.replaceAll([]).catch(() => undefined);
      repo.setKv(KV.categories, JSON.stringify(fresh.categories)).catch(() => undefined);
      repo.setKv(KV.settings, JSON.stringify(fresh.settings)).catch(() => undefined);
      repo.setKv(KV.budgets, JSON.stringify(fresh.budgets)).catch(() => undefined);
      repo.setKv(KV.recurring, JSON.stringify(fresh.recurring)).catch(() => undefined);
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      ready,
      backend,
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
      replaceData,
      resetData,
    }),
    [
      data,
      ready,
      backend,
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
