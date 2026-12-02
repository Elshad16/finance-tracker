export type TxType = 'expense' | 'income';

/** Источник автоматического обновления курсов: Нацбанк РК или резервный сервис. */
export type RatesSource = 'nbk' | 'er-api';

export interface Category {
  id: string;
  name: string;
  /** Ключ перевода для стандартных категорий; у пользовательских отсутствует. */
  nameKey?: string;
  /** Ключ линейной иконки из набора; у старых данных может быть эмодзи. */
  icon: string;
  color: string;
  type: TxType;
}

export interface CurrencyDef {
  code: string;
  symbol: string;
  name: string;
  /** Ключ перевода для стандартных валют; у добавленных вручную отсутствует. */
  nameKey?: string;
  /** Сколько единиц базовой валюты стоит 1 единица этой валюты. Для базовой = 1. */
  rate: number;
  /** Курс задан вручную: автообновление его не перезаписывает. */
  manualRate?: boolean;
}

export interface ReminderSettings {
  enabled: boolean;
  hour: number;
  minute: number;
}

export interface Settings {
  baseCurrency: string;
  /** Валюта, в которой показывается карта баланса на главной. По умолчанию — базовая. */
  displayCurrency?: string;
  /** Свой акцентный цвет интерфейса в формате #RRGGBB. */
  accentColor?: string;
  /** Язык интерфейса; 'system' — по языку устройства. */
  language?: 'system' | 'ru' | 'kk' | 'en';
  currencies: CurrencyDef[];
  reminder: ReminderSettings;
  /** ISO-время последнего успешного обновления курсов из интернета. */
  ratesUpdatedAt?: string;
  /** Источник последнего успешного автообновления курсов. */
  ratesSource?: RatesSource;
  /** Дата курса НБ РК в формате YYYY-MM-DD. */
  ratesDate?: string;
  /** Выбранный на главной счёт: id счёта или undefined («Все счета»). */
  accountFilter?: string;
  /** Ежедневная сводка «как прошёл день». */
  digest?: DigestSettings;
}

export interface DigestSettings {
  enabled: boolean;
  hour: number;
  minute: number;
}

export interface Transaction {
  id: string;
  type: TxType;
  /** Сумма в исходной валюте операции. */
  amount: number;
  /** Код валюты операции. */
  currency: string;
  /** Курс к базовой валюте на момент создания операции. */
  rate: number;
  categoryId: string;
  /** Счёт, к которому относится операция. */
  accountId?: string;
  /** ISO-дата вида YYYY-MM-DD (локальная). */
  date: string;
  note: string;
  createdAt: number;
}

export interface Account {
  id: string;
  name: string;
  /** Ключ линейной иконки (card, cash…). */
  icon?: string;
  /** Эмодзи оставлен для совместимости со старыми бэкапами. */
  emoji: string;
  color: string;
  currency: string;
  initialBalance: number;
  archived: boolean;
}

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  /** Сумма списания в валюте счёта-источника. */
  amountFrom: number;
  /** Сумма зачисления в валюте счёта-получателя. */
  amountTo: number;
  date: string;
  note: string;
  createdAt: number;
}

export interface GoalContribution {
  id: string;
  /** Сумма в валюте цели; отрицательная означает вывод средств. */
  amount: number;
  /** ISO-дата вида YYYY-MM-DD (локальная). */
  date: string;
  /** Счёт, с которого взнос списан (или на который возвращён). */
  accountId?: string;
  note: string;
  createdAt?: number;
}

export interface Goal {
  id: string;
  name: string;
  icon?: string;
  emoji: string;
  color: string;
  targetAmount: number;
  currency: string;
  /** Необязательный дедлайн вида YYYY-MM-DD. */
  deadline?: string;
  contributions: GoalContribution[];
}

export type DebtDirection = 'owedToMe' | 'iOwe';

export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  note: string;
  /** Счёт, на котором отражено движение денег (если включено). */
  accountId?: string;
  /** id операции, созданной для этой выплаты. */
  transactionId?: string;
  createdAt: number;
}

export interface Debt {
  id: string;
  direction: DebtDirection;
  person: string;
  /** Изначальная сумма долга в валюте `currency`. */
  amount: number;
  currency: string;
  /** Дата выдачи долга вида YYYY-MM-DD. */
  date?: string;
  /** Необязательный срок возврата вида YYYY-MM-DD. */
  dueDate?: string;
  note: string;
  payments: DebtPayment[];
  /** id запланированного уведомления о сроке. */
  reminderId?: string;
  createdAt: number;
}

export interface WorkInterval {
  /** HH:MM */
  start: string;
  /** HH:MM; может быть меньше start — интервал через полночь. */
  end: string;
}

export interface WorkDay {
  id: string;
  /** Одна запись на дату. */
  date: string;
  income: number;
  expenses: number;
  intervals: WorkInterval[];
  note: string;
  /** Если доход отражён в операциях: счёт и id операции. */
  accountId?: string;
  transactionId?: string;
  createdAt: number;
}

export type SubscriptionPeriod = 'week' | 'month' | 'year';

export interface Subscription {
  id: string;
  name: string;
  /** Ключ иконки (emoji на время до линейного набора). */
  icon: string;
  amount: number;
  currency: string;
  period: SubscriptionPeriod;
  /** Для period='month': раз в N месяцев (1 — каждый месяц). */
  everyMonths?: number;
  /** Дата первого платежа — от неё считается следующая. */
  firstPaymentDate: string;
  categoryId: string;
  accountId?: string;
  note: string;
  active: boolean;
  /** За сколько дней напоминать до платежа. */
  remindDaysBefore: number[];
  /** Последний период, за который создана операция. */
  lastAppliedDate?: string;
  createdAt: number;
}

export interface AppData {
  version: number;
  transactions: Transaction[];
  categories: Category[];
  settings: Settings;
  /** Месячные лимиты: id категории расхода → сумма в базовой валюте. */
  budgets: Record<string, number>;
  /** Правила повторяющихся операций. */
  recurring: RecurringRule[];
  /** Счета (кошельки). */
  accounts: Account[];
  /** Переводы между счетами (не входят в доходы/расходы). */
  transfers: Transfer[];
  /** Финансовые цели и накопления (не входят в доходы/расходы). */
  goals: Goal[];
  /** Долги: кто кому должен. */
  debts: Debt[];
  /** Дни подработки. */
  workDays: WorkDay[];
  /** Подписки (только источник истины для напоминаний и платежей). */
  subscriptions: Subscription[];
}

export interface RecurringRule {
  id: string;
  type: TxType;
  amount: number;
  currency: string;
  rate: number;
  categoryId: string;
  note: string;
  /** Счёт, на который записываются созданные операции; по умолчанию — 'main'. */
  accountId?: string;
  /** День месяца, когда создаётся операция (1–28). */
  dayOfMonth: number;
  enabled: boolean;
  /** Месяц (YYYY-MM), за который операция уже создана. */
  lastAppliedMonth: string | null;
  /** Месяц создания правила (YYYY-MM); раньше него операции не создаются. */
  createdMonth?: string;
}

export type TabKey = 'home' | 'transactions' | 'calc' | 'stats' | 'settings';
