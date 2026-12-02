import type { RecurringRule, Transaction } from '../types';
import { addMonthsKey, daysInMonth, todayISO } from './date';
import { makeId } from './id';

export interface RecurringResult {
  rules: RecurringRule[];
  created: Transaction[];
}

/** Сколько последних месяцев максимум догоняем, включая текущий. */
const MAX_CATCHUP_MONTHS = 36;

/**
 * Догоняет пропущенные месяцы по активным правилам.
 *
 * Операции создаются за все месяцы со следующего после `lastAppliedMonth`
 * (либо с `createdMonth`, если правило ещё ни разу не применялось; если нет и
 * его — не дальше 36 месяцев назад) и до текущего месяца включительно.
 * За текущий месяц операция появляется только тогда, когда нужный день уже
 * наступил. Дата ужимается до последнего дня короткого месяца.
 *
 * Функция чистая: исходные правила и массив не мутируются, единственный
 * побочный эффект — неповторимый id из `makeId()`.
 */
export function applyRecurring(
  rules: RecurringRule[],
  today: string = todayISO(),
  now: number = Date.now(),
): RecurringResult {
  const currentMonth = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  // Самое раннее начало: 36 последних месяцев вместе с текущим.
  const earliestMonth = addMonthsKey(currentMonth, -(MAX_CATCHUP_MONTHS - 1));
  const created: Transaction[] = [];

  const next = rules.map((rule) => {
    if (!rule.enabled) return rule;
    if (rule.lastAppliedMonth === currentMonth) return rule;

    const startMonth = rule.lastAppliedMonth
      ? addMonthsKey(rule.lastAppliedMonth, 1)
      : rule.createdMonth ?? earliestMonth;

    // Раньше месяца создания правила операций быть не может.
    let fromMonth = startMonth;
    if (rule.createdMonth && fromMonth < rule.createdMonth) fromMonth = rule.createdMonth;
    if (fromMonth < earliestMonth) fromMonth = earliestMonth;
    if (fromMonth > currentMonth) return rule;

    let lastCreatedMonth: string | null = null;

    for (let i = 0; i < MAX_CATCHUP_MONTHS; i += 1) {
      const month = addMonthsKey(fromMonth, i);
      if (month > currentMonth) break;

      // В коротком месяце день ужимается до последнего числа месяца.
      const day = Math.min(rule.dayOfMonth, daysInMonth(month));
      // За текущий месяц операция создаётся только когда день уже наступил.
      if (month === currentMonth && todayDay < day) break;

      created.push({
        id: makeId(),
        type: rule.type,
        amount: rule.amount,
        currency: rule.currency,
        rate: rule.rate,
        categoryId: rule.categoryId,
        accountId: rule.accountId ?? 'main',
        date: `${month}-${String(day).padStart(2, '0')}`,
        note: rule.note,
        createdAt: now,
      });
      lastCreatedMonth = month;
    }

    // День текущего месяца ещё не наступил — отметку о применении не двигаем.
    if (lastCreatedMonth === null) return rule;
    return { ...rule, lastAppliedMonth: lastCreatedMonth };
  });

  // Операции разных правил идут вперемешку — отдаём их по возрастанию даты.
  created.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return { rules: next, created };
}

/** Ближайшая дата следующего списания — для подписи в списке правил. */
export function nextRunLabel(rule: RecurringRule, today: string = todayISO()): string {
  if (!rule.enabled) return 'выключено';
  return `${rule.dayOfMonth}-го числа каждого месяца`;
}
