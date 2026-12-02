/**
 * Тексты ежедневной сводки. Локальное уведомление не умеет считать цифры
 * в момент показа, поэтому текст с актуальными суммами готовится заранее
 * и перепланируется при изменениях данных.
 */

export interface DigestNumbers {
  /** Расходы за сегодня (в базовой валюте). */
  expenses: number;
  /** Доходы за сегодня. */
  incomes: number;
  /** Остаток бюджета текущего месяца, если бюджеты заданы. */
  budgetLeft?: number | null;
  /** Есть ли за сегодня хотя бы одна операция. */
  hasRecords: boolean;
  /** Валюта для форматирования сумм. */
  currency: { symbol: string };
}

export interface DigestTextDeps {
  format: (amount: number, currency?: { symbol: string }) => string;
  t: (key: string, params?: Record<string, string | number>) => string;
}

/** Строка «Сегодня: расходы X, доходы Y[, остаток бюджета Z]». */
export function buildDigestText(numbers: DigestNumbers, deps: DigestTextDeps): string {
  if (!numbers.hasRecords) {
    return deps.t('digest.noRecords');
  }

  const params: Record<string, string> = {
    expenses: deps.format(numbers.expenses, numbers.currency),
    incomes: deps.format(numbers.incomes, numbers.currency),
  };

  if (typeof numbers.budgetLeft === 'number' && Number.isFinite(numbers.budgetLeft)) {
    params.left = deps.format(Math.max(0, numbers.budgetLeft), numbers.currency);
    return deps.t('digest.withBudget', params);
  }

  return deps.t('digest.withRecords', params);
}

/** Нейтральный текст для дальних дней (цифр на них ещё нет). */
export function buildNeutralDigestText(deps: Pick<DigestTextDeps, 't'>): string {
  return deps.t('digest.neutral');
}
