import type { Account, CurrencyDef, Goal, Transaction, Transfer } from '../types';

export type RatesMap = Record<string, number>;

/** Карта «код валюты → сколько базовой валюты стоит 1 единица». */
export function ratesFromCurrencies(currencies: CurrencyDef[]): RatesMap {
  const rates: RatesMap = {};
  for (const currency of currencies) {
    rates[currency.code] = currency.rate > 0 ? currency.rate : 1;
  }
  return rates;
}

export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: RatesMap,
): number {
  if (from === to) return amount;
  const fromRate = rates[from] ?? 1;
  const toRate = rates[to] ?? 1;
  return (amount * fromRate) / toRate;
}

/**
 * Баланс счёта в его валюте: начальный остаток + доходы − расходы
 * + поступления по переводам − списания по переводам − взносы в цели.
 */
export function accountBalance(
  account: Account,
  transactions: Transaction[],
  transfers: Transfer[],
  rates: RatesMap,
  goals: Goal[] = [],
): number {
  let balance = account.initialBalance;

  for (const tx of transactions) {
    if ((tx.accountId ?? 'main') !== account.id) continue;
    const value = convertCurrency(tx.amount, tx.currency, account.currency, rates);
    balance += tx.type === 'income' ? value : -value;
  }

  for (const transfer of transfers) {
    if (transfer.fromAccountId === account.id) balance -= transfer.amountFrom;
    if (transfer.toAccountId === account.id) balance += transfer.amountTo;
  }

  for (const goal of goals) {
    for (const contribution of goal.contributions) {
      if (contribution.accountId !== account.id) continue;
      const value = convertCurrency(
        contribution.amount,
        goal.currency,
        account.currency,
        rates,
      );
      balance -= value;
    }
  }

  return balance;
}

/** Суммарный баланс активных счетов в базовой валюте. */
export function totalBalanceInBase(
  accounts: Account[],
  transactions: Transaction[],
  transfers: Transfer[],
  rates: RatesMap,
  goals: Goal[] = [],
): number {
  return accounts
    .filter((account) => !account.archived)
    .reduce((sum, account) => {
      const balance = accountBalance(account, transactions, transfers, rates, goals);
      return sum + convertCurrency(balance, account.currency, baseCodeOf(rates), rates);
    }, 0);
}

/** Базовая валюта — та, у которой курс 1 (по построению словаря). */
function baseCodeOf(rates: RatesMap): string {
  const entry = Object.entries(rates).find(([, rate]) => rate === 1);
  return entry ? entry[0] : 'KZT';
}

/** Последний оставшийся счёт удалять нельзя. */
export function canDeleteAccount(accounts: Account[]): boolean {
  return accounts.length > 1;
}

export function activeAccounts(accounts: Account[]): Account[] {
  return accounts.filter((account) => !account.archived);
}

export function accountById(accounts: Account[], id: string | undefined): Account | undefined {
  if (!id) return accounts[0];
  return accounts.find((account) => account.id === id) ?? accounts[0];
}

/**
 * Счёт по умолчанию для новой операции — тот, что использовался последним.
 * Если операций ещё нет, берём первый счёт.
 */
export function lastUsedAccountId(
  transactions: Transaction[],
  accounts: Account[],
): string {
  let latest: Transaction | null = null;
  for (const tx of transactions) {
    if (!tx.accountId) continue;
    if (!latest) {
      latest = tx;
      continue;
    }
    if (
      tx.createdAt > latest.createdAt ||
      (tx.createdAt === latest.createdAt && tx.date > latest.date)
    ) {
      latest = tx;
    }
  }
  if (latest?.accountId && accounts.some((a) => a.id === latest!.accountId)) {
    return latest.accountId;
  }
  return accounts[0]?.id ?? 'main';
}

/** Фильтр по счёту: 'all' — все счета, иначе конкретный accountId. */
export function filterByAccount<T extends { accountId?: string }>(
  items: T[],
  accountId: string,
): T[] {
  if (accountId === 'all') return items;
  return items.filter((item) => (item.accountId ?? 'main') === accountId);
}
