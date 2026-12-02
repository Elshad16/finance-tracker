import { normalizeHex } from '../lib/accent';
import { ensureDebtCategories } from '../lib/debts';
import {
  iconForAccount,
  iconForCategoryId,
  normalizeIcon,
} from '../lib/icons';
import { defaultAccounts, makeInitialData } from '../lib/defaults';
import type {
  AppData,
  Account,
  Subscription,
  Category,
  Debt,
  DebtPayment,
  Goal,
  WorkDay,
  WorkInterval,
  GoalContribution,
  RecurringRule,
  Settings,
  Transaction,
  Transfer,
} from '../types';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function sanitizeCategories(raw: unknown, fallback: Category[]): Category[] {
  if (!Array.isArray(raw)) return fallback;
  const list = raw.filter(
    (c): c is Category =>
      !!c &&
      typeof c === 'object' &&
      typeof (c as Category).id === 'string' &&
      typeof (c as Category).name === 'string',
  );
  if (list.length === 0) return fallback;
  return list.map((category) => ({
    ...category,
    icon: iconForCategoryId(category.id, category.icon),
  }));
}

export function sanitizeSettings(raw: unknown, fallback: Settings): Settings {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<Settings>;
  return {
    ...fallback,
    ...obj,
    reminder: { ...fallback.reminder, ...(obj.reminder ?? {}) },
    digest: { ...fallback.digest!, ...(obj.digest ?? {}) },
    currencies:
      Array.isArray(obj.currencies) && obj.currencies.length > 0
        ? obj.currencies
        : fallback.currencies,
    displayCurrency:
      typeof obj.displayCurrency === 'string' ? obj.displayCurrency : undefined,
    accentColor:
      typeof obj.accentColor === 'string' && normalizeHex(obj.accentColor)
        ? (normalizeHex(obj.accentColor) as string)
        : undefined,
    language:
      obj.language === 'ru' || obj.language === 'kk' || obj.language === 'en'
        ? obj.language
        : 'system',
  };
}

export function sanitizeBudgets(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      result[key] = value;
    }
  }
  return result;
}

export function sanitizeRecurring(raw: unknown): RecurringRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is RecurringRule =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as RecurringRule).id === 'string' &&
      Number.isFinite((r as RecurringRule).amount) &&
      typeof (r as RecurringRule).dayOfMonth === 'number',
  );
}

export function sanitizeAccounts(raw: unknown, currency: string): Account[] {
  if (!Array.isArray(raw)) return defaultAccounts(currency);
  const list = raw.filter(
    (a): a is Account =>
      !!a &&
      typeof a === 'object' &&
      typeof (a as Account).id === 'string' &&
      typeof (a as Account).name === 'string' &&
      typeof (a as Account).currency === 'string',
  );
  if (list.length === 0) return defaultAccounts(currency);
  return list.map((account) => ({
    ...account,
    icon: iconForAccount(account.id, account.icon ?? account.emoji),
  }));
}

export function sanitizeTransfers(raw: unknown, accountIds: Set<string>): Transfer[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (t): t is Transfer =>
      !!t &&
      typeof t === 'object' &&
      typeof (t as Transfer).id === 'string' &&
      accountIds.has((t as Transfer).fromAccountId) &&
      accountIds.has((t as Transfer).toAccountId) &&
      Number.isFinite((t as Transfer).amountFrom) &&
      Number.isFinite((t as Transfer).amountTo),
  );
}

export function sanitizeGoals(raw: unknown, accountIds: Set<string>): Goal[] {
  if (!Array.isArray(raw)) return [];
  const goals: Goal[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Partial<Goal>;
    if (typeof g.id !== 'string' || g.id.length === 0) continue;
    if (typeof g.name !== 'string' || g.name.trim().length === 0) continue;
    if (typeof g.targetAmount !== 'number' || !Number.isFinite(g.targetAmount) || g.targetAmount <= 0) {
      continue;
    }

    const rawContribs = Array.isArray(g.contributions) ? g.contributions : [];
    const contributions: GoalContribution[] = [];
    rawContribs.forEach((cItem, index) => {
      if (!cItem || typeof cItem !== 'object') return;
      const c = cItem as Partial<GoalContribution>;
      if (typeof c.amount !== 'number' || !Number.isFinite(c.amount) || c.amount === 0) return;
      if (typeof c.date !== 'string' || !ISO_DATE.test(c.date)) return;
      contributions.push({
        id: typeof c.id === 'string' && c.id.length > 0 ? c.id : `${g.id}_c_${index}`,
        amount: c.amount,
        date: c.date,
        accountId:
          typeof c.accountId === 'string' && accountIds.has(c.accountId)
            ? c.accountId
            : undefined,
        note: typeof c.note === 'string' ? c.note : '',
        createdAt:
          typeof c.createdAt === 'number' && Number.isFinite(c.createdAt)
            ? c.createdAt
            : undefined,
      });
    });

    goals.push({
      id: g.id,
      name: g.name.trim(),
      icon: normalizeIcon(g.icon, g.emoji, 'target'),
      emoji: typeof g.emoji === 'string' && g.emoji ? g.emoji : '🎯',
      color: typeof g.color === 'string' && normalizeHex(g.color) ? (normalizeHex(g.color) as string) : '#4F46E5',
      targetAmount: g.targetAmount,
      currency: typeof g.currency === 'string' && g.currency ? g.currency : 'KZT',
      deadline: typeof g.deadline === 'string' && ISO_DATE.test(g.deadline) ? g.deadline : undefined,
      contributions,
    });
  }
  return goals;
}

export function sanitizeSubscriptions(
  raw: unknown,
  categoryIds: Set<string>,
  accountIds: Set<string>,
): Subscription[] {
  if (!Array.isArray(raw)) return [];
  const result: Subscription[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<Subscription>;
    if (typeof s.id !== 'string' || !s.id) continue;
    if (typeof s.name !== 'string' || !s.name.trim()) continue;
    if (typeof s.amount !== 'number' || !Number.isFinite(s.amount) || s.amount <= 0) {
      continue;
    }
    if (typeof s.firstPaymentDate !== 'string' || !ISO_DATE.test(s.firstPaymentDate)) {
      continue;
    }
    if (s.period !== 'week' && s.period !== 'month' && s.period !== 'year') continue;
    if (typeof s.categoryId !== 'string' || !categoryIds.has(s.categoryId)) continue;
    result.push({
      id: s.id,
      name: s.name.trim(),
      icon: normalizeIcon(s.icon, s.icon, 'package'),
      amount: s.amount,
      currency: typeof s.currency === 'string' && s.currency ? s.currency : 'KZT',
      period: s.period,
      everyMonths:
        typeof s.everyMonths === 'number' && Number.isFinite(s.everyMonths) && s.everyMonths >= 1
          ? Math.round(s.everyMonths)
          : 1,
      firstPaymentDate: s.firstPaymentDate,
      categoryId: s.categoryId,
      accountId:
        typeof s.accountId === 'string' && accountIds.has(s.accountId)
          ? s.accountId
          : undefined,
      note: typeof s.note === 'string' ? s.note : '',
      active: s.active !== false,
      remindDaysBefore:
        Array.isArray(s.remindDaysBefore) &&
        s.remindDaysBefore.length > 0 &&
        s.remindDaysBefore.every((d) => typeof d === 'number' && d >= 0 && d <= 60)
          ? s.remindDaysBefore
          : [7, 3],
      lastAppliedDate:
        typeof s.lastAppliedDate === 'string' && ISO_DATE.test(s.lastAppliedDate)
          ? s.lastAppliedDate
          : undefined,
      createdAt:
        typeof s.createdAt === 'number' && Number.isFinite(s.createdAt)
          ? s.createdAt
          : Date.now(),
    });
  }
  return result;
}

export function sanitizeWorkDays(raw: unknown, accountIds: Set<string>): WorkDay[] {
  if (!Array.isArray(raw)) return [];
  const result: WorkDay[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const w = item as Partial<WorkDay>;
    if (typeof w.id !== 'string' || !w.id) continue;
    if (typeof w.date !== 'string' || !ISO_DATE.test(w.date)) continue;
    if (typeof w.income !== 'number' || !Number.isFinite(w.income) || w.income < 0) {
      continue;
    }
    const intervals: WorkInterval[] = [];
    const rawIntervals = Array.isArray(w.intervals) ? w.intervals : [];
    for (const rawInterval of rawIntervals) {
      if (!rawInterval || typeof rawInterval !== 'object') continue;
      const interval = rawInterval as Partial<WorkInterval>;
      if (typeof interval.start !== 'string' || typeof interval.end !== 'string') continue;
      if (!/^\d{1,2}:\d{2}$/.test(interval.start)) continue;
      if (!/^\d{1,2}:\d{2}$/.test(interval.end)) continue;
      intervals.push({ start: interval.start, end: interval.end });
    }
    result.push({
      id: w.id,
      date: w.date,
      income: w.income,
      expenses:
        typeof w.expenses === 'number' && Number.isFinite(w.expenses) && w.expenses >= 0
          ? w.expenses
          : 0,
      intervals,
      note: typeof w.note === 'string' ? w.note : '',
      accountId:
        typeof w.accountId === 'string' && accountIds.has(w.accountId)
          ? w.accountId
          : undefined,
      transactionId:
        typeof w.transactionId === 'string' ? w.transactionId : undefined,
      createdAt:
        typeof w.createdAt === 'number' && Number.isFinite(w.createdAt)
          ? w.createdAt
          : Date.now(),
    });
  }
  return result;
}

export function sanitizeDebts(raw: unknown, accountIds: Set<string>): Debt[] {
  if (!Array.isArray(raw)) return [];
  const debts: Debt[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Partial<Debt>;
    if (typeof d.id !== 'string' || d.id.length === 0) continue;
    if (d.direction !== 'owedToMe' && d.direction !== 'iOwe') continue;
    if (typeof d.person !== 'string' || d.person.trim().length === 0) continue;
    if (typeof d.amount !== 'number' || !Number.isFinite(d.amount) || d.amount <= 0) {
      continue;
    }

    const rawPayments = Array.isArray(d.payments) ? d.payments : [];
    const payments: DebtPayment[] = [];
    rawPayments.forEach((pItem, index) => {
      if (!pItem || typeof pItem !== 'object') return;
      const p = pItem as Partial<DebtPayment>;
      if (typeof p.amount !== 'number' || !Number.isFinite(p.amount) || p.amount <= 0) {
        return;
      }
      if (typeof p.date !== 'string' || !ISO_DATE.test(p.date)) return;
      payments.push({
        id: typeof p.id === 'string' && p.id.length > 0 ? p.id : `${d.id}_p_${index}`,
        amount: p.amount,
        date: p.date,
        note: typeof p.note === 'string' ? p.note : '',
        accountId:
          typeof p.accountId === 'string' && accountIds.has(p.accountId)
            ? p.accountId
            : undefined,
        transactionId:
          typeof p.transactionId === 'string' ? p.transactionId : undefined,
        createdAt:
          typeof p.createdAt === 'number' && Number.isFinite(p.createdAt)
            ? p.createdAt
            : Date.now(),
      });
    });

    debts.push({
      id: d.id,
      direction: d.direction,
      person: d.person.trim(),
      amount: d.amount,
      currency: typeof d.currency === 'string' && d.currency ? d.currency : 'KZT',
      date:
        typeof d.date === 'string' && ISO_DATE.test(d.date) ? d.date : undefined,
      dueDate:
        typeof d.dueDate === 'string' && ISO_DATE.test(d.dueDate) ? d.dueDate : undefined,
      note: typeof d.note === 'string' ? d.note : '',
      payments,
      reminderId: typeof d.reminderId === 'string' ? d.reminderId : undefined,
      createdAt:
        typeof d.createdAt === 'number' && Number.isFinite(d.createdAt)
          ? d.createdAt
          : Date.now(),
    });
  }
  return debts;
}

/** Приводит произвольный объект к валидной операции или отбрасывает его. */
export function normalizeTransaction(raw: unknown): Transaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<Transaction>;

  if (typeof t.id !== 'string' || t.id.length === 0) return null;
  if (t.type !== 'expense' && t.type !== 'income') return null;
  if (typeof t.amount !== 'number' || !Number.isFinite(t.amount) || t.amount <= 0) {
    return null;
  }
  if (typeof t.date !== 'string' || !ISO_DATE.test(t.date)) return null;
  if (typeof t.categoryId !== 'string' || t.categoryId.length === 0) return null;

  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    currency: typeof t.currency === 'string' && t.currency ? t.currency : 'KZT',
    rate: typeof t.rate === 'number' && Number.isFinite(t.rate) && t.rate > 0 ? t.rate : 1,
    categoryId: t.categoryId,
    accountId: typeof t.accountId === 'string' && t.accountId ? t.accountId : 'main',
    date: t.date,
    note: typeof t.note === 'string' ? t.note : '',
    createdAt:
      typeof t.createdAt === 'number' && Number.isFinite(t.createdAt)
        ? t.createdAt
        : Date.now(),
  };
}

export interface CleanResult {
  data: AppData;
  /** Сколько операций отброшено как некорректные. */
  skipped: number;
  /** Сколько операций переназначено на другую категорию или счёт. */
  reassigned: number;
}

/**
 * Проверяет и чистит данные (импорт бэкапа, миграция): невалидные записи
 * отбрасываются, ссылки на удалённые категории и счёта переназначаются.
 */
export function sanitizeAppData(raw: unknown): CleanResult {
  const base = makeInitialData();
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppData>;

  const categories = ensureDebtCategories(
    sanitizeCategories(obj.categories, base.categories),
  );
  const categoryIds = new Set(categories.map((c) => c.id));
  const fallbackExpense = categories.find((c) => c.type === 'expense');
  const fallbackIncome = categories.find((c) => c.type === 'income');

  const settings = sanitizeSettings(obj.settings, base.settings);
  const accounts = sanitizeAccounts(obj.accounts, settings.baseCurrency);
  const accountIds = new Set(accounts.map((a) => a.id));
  const fallbackAccount = accounts[0]?.id ?? 'main';

  const rawTransactions = Array.isArray(obj.transactions) ? obj.transactions : [];
  let skipped = 0;
  let reassigned = 0;
  const transactions: Transaction[] = [];

  for (const item of rawTransactions) {
    const tx = normalizeTransaction(item);
    if (!tx) {
      skipped += 1;
      continue;
    }
    if (!categoryIds.has(tx.categoryId)) {
      const fallback = tx.type === 'income' ? fallbackIncome : fallbackExpense;
      if (!fallback) {
        skipped += 1;
        continue;
      }
      tx.categoryId = fallback.id;
      reassigned += 1;
    }
    if (!tx.accountId || !accountIds.has(tx.accountId)) {
      tx.accountId = fallbackAccount;
      reassigned += 1;
    }
    transactions.push(tx);
  }

  return {
    data: {
      version: base.version,
      transactions,
      categories,
      settings,
      budgets: sanitizeBudgets(obj.budgets),
      recurring: sanitizeRecurring(obj.recurring),
      accounts,
      transfers: sanitizeTransfers(obj.transfers, accountIds),
      goals: sanitizeGoals(obj.goals, accountIds),
      debts: sanitizeDebts(obj.debts, accountIds),
      workDays: sanitizeWorkDays(obj.workDays, accountIds),
      subscriptions: sanitizeSubscriptions(obj.subscriptions, categoryIds, accountIds),
    },
    skipped,
    reassigned,
  };
}
