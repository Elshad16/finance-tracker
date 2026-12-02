import type { Category, Debt, DebtDirection, TxType } from '../types';
import { convertCurrency, type RatesMap } from './accounts';
import { todayISO } from './date';
import { roundMoney } from './money';

/** Системные категории для отражённых в счетах долговых операций. */
export const DEBT_EXPENSE_CATEGORY_ID = 'exp_debt';
export const DEBT_INCOME_CATEGORY_ID = 'inc_debt';
const DEBT_CATEGORY_COLOR = '#F59E0B';

/** Добавляет системные категории «Долги», если их ещё нет (миграция старых данных). */
export function ensureDebtCategories(categories: Category[]): Category[] {
  const missing: Category[] = [];
  if (!categories.some((c) => c.id === DEBT_EXPENSE_CATEGORY_ID)) {
    missing.push({
      id: DEBT_EXPENSE_CATEGORY_ID,
      name: 'Долги',
      nameKey: 'categories.debt',
      icon: 'handshake',
      color: DEBT_CATEGORY_COLOR,
      type: 'expense',
    });
  }
  if (!categories.some((c) => c.id === DEBT_INCOME_CATEGORY_ID)) {
    missing.push({
      id: DEBT_INCOME_CATEGORY_ID,
      name: 'Долги',
      nameKey: 'categories.debt',
      icon: 'handshake',
      color: DEBT_CATEGORY_COLOR,
      type: 'income',
    });
  }
  return missing.length > 0 ? [...categories, ...missing] : categories;
}

export function debtPaidAmount(debt: Debt): number {
  let sum = 0;
  for (const payment of debt.payments) {
    sum += payment.amount;
  }
  return roundMoney(sum);
}

/** Остаток долга (может быть отрицательным при переплате). */
export function debtRemaining(debt: Debt): number {
  return roundMoney(debt.amount - debtPaidAmount(debt));
}

export function debtIsClosed(debt: Debt): boolean {
  return debtRemaining(debt) <= 0.005;
}

export function debtIsOverdue(debt: Debt, today: string = todayISO()): boolean {
  if (debtIsClosed(debt)) return false;
  return !!debt.dueDate && debt.dueDate < today;
}

export function debtRemainingInBase(
  debt: Debt,
  rates: RatesMap,
  baseCode: string,
): number {
  const remaining = Math.max(0, debtRemaining(debt));
  return convertCurrency(remaining, debt.currency, baseCode, rates);
}

export type PaymentValidation = 'ok' | 'notPositive' | 'exceeds';

/**
 * Проверка суммы платежа. Переплату запрещаем: остаток в валюте долга
 * не должен уходить в минус, иначе ломаются итоги и прогресс.
 * Прощение остатка — это удаление долга, а не платёж.
 */
export function validatePayment(debt: Debt, amount: number): PaymentValidation {
  if (!Number.isFinite(amount) || amount <= 0) return 'notPositive';
  const remaining = debtRemaining(debt);
  if (amount > remaining + 0.005) return 'exceeds';
  return 'ok';
}

export function removePayment(debt: Debt, paymentId: string): Debt {
  return { ...debt, payments: debt.payments.filter((p) => p.id !== paymentId) };
}

export interface DebtsSummary {
  /** Сколько мне должны (в базовой валюте). */
  owedToMeBase: number;
  /** Сколько я должен (в базовой валюте). */
  iOweBase: number;
  owedToMeCount: number;
  iOweCount: number;
  overdueCount: number;
}

export function debtsSummary(
  debts: Debt[],
  rates: RatesMap,
  baseCode: string,
  today: string = todayISO(),
): DebtsSummary {
  let owedToMeBase = 0;
  let iOweBase = 0;
  let owedToMeCount = 0;
  let iOweCount = 0;
  let overdueCount = 0;

  for (const debt of debts) {
    if (debtIsClosed(debt)) continue;
    const value = debtRemainingInBase(debt, rates, baseCode);
    if (debt.direction === 'owedToMe') {
      owedToMeBase += value;
      owedToMeCount += 1;
    } else {
      iOweBase += value;
      iOweCount += 1;
    }
    if (debtIsOverdue(debt, today)) overdueCount += 1;
  }

  return {
    owedToMeBase: roundMoney(owedToMeBase),
    iOweBase: roundMoney(iOweBase),
    owedToMeCount,
    iOweCount,
    overdueCount,
  };
}

/**
 * Тип операции, которой долг отражается в счёте.
 * issue — выдача/получение долга, payment — погашение.
 */
export function debtTransactionType(
  direction: DebtDirection,
  kind: 'issue' | 'payment',
): TxType {
  if (kind === 'issue') {
    // Даю в долг — деньги уходят; беру в долг — приходят.
    return direction === 'owedToMe' ? 'expense' : 'income';
  }
  // Мне возвращают — приход; я возвращаю — расход.
  return direction === 'owedToMe' ? 'income' : 'expense';
}

export function debtCategoryFor(type: TxType): string {
  return type === 'income' ? DEBT_INCOME_CATEGORY_ID : DEBT_EXPENSE_CATEGORY_ID;
}

/** Открытые долги в выбранном направлении, сначала просроченные и ближайшие по сроку. */
export function openDebts(
  debts: Debt[],
  direction: DebtDirection,
  today: string = todayISO(),
): Debt[] {
  const filtered = debts.filter((debt) => debt.direction === direction && !debtIsClosed(debt));
  return filtered.sort((a, b) => {
    const aOver = debtIsOverdue(a, today) ? 0 : 1;
    const bOver = debtIsOverdue(b, today) ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;
    const aDue = a.dueDate ?? '9999-99-99';
    const bDue = b.dueDate ?? '9999-99-99';
    return aDue < bDue ? -1 : 1;
  });
}

export type DebtAmountValidation = 'ok' | 'notPositive' | 'belowPaid';

/**
 * Сумму долга можно менять вверх («дали ещё»), но нельзя опустить ниже
 * уже выплаченного: иначе остаток станет отрицательным и итоги поедут.
 */
export function validateDebtAmount(debt: Debt, amount: number): DebtAmountValidation {
  if (!Number.isFinite(amount) || amount <= 0) return 'notPositive';
  if (amount + 0.005 < debtPaidAmount(debt)) return 'belowPaid';
  return 'ok';
}
