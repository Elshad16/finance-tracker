export type TxType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  /** Ключ перевода для стандартных категорий; у пользовательских отсутствует. */
  nameKey?: string;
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
  /** ISO-дата вида YYYY-MM-DD (локальная). */
  date: string;
  note: string;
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
}

export interface RecurringRule {
  id: string;
  type: TxType;
  amount: number;
  currency: string;
  rate: number;
  categoryId: string;
  note: string;
  /** День месяца, когда создаётся операция (1–28). */
  dayOfMonth: number;
  enabled: boolean;
  /** Месяц (YYYY-MM), за который операция уже создана. */
  lastAppliedMonth: string | null;
}

export type TabKey = 'home' | 'transactions' | 'stats' | 'settings';
