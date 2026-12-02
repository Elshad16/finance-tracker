import { iconForAccount, iconForCategoryId } from './icons';
import type { AppData, Account, Category, CurrencyDef } from '../types';
import { categoryPalette } from '../theme/tokens';

/** Базовые валюты «из коробки». Курс — сколько KZT стоит 1 единица валюты. */
export const DEFAULT_CURRENCIES: CurrencyDef[] = [
  { code: 'KZT', symbol: '₸', name: 'Казахстанский тенге', nameKey: 'currencies.KZT', rate: 1 },
  { code: 'USD', symbol: '$', name: 'Доллар США', nameKey: 'currencies.USD', rate: 540 },
  { code: 'EUR', symbol: '€', name: 'Евро', nameKey: 'currencies.EUR', rate: 585 },
  { code: 'RUB', symbol: '₽', name: 'Российский рубль', nameKey: 'currencies.RUB', rate: 6.7 },
  { code: 'CNY', symbol: '¥', name: 'Китайский юань', nameKey: 'currencies.CNY', rate: 76 },
  { code: 'TRY', symbol: '₺', name: 'Турецкая лира', nameKey: 'currencies.TRY', rate: 13 },
  { code: 'UZS', symbol: 'soʻm', name: 'Узбекский сум', nameKey: 'currencies.UZS', rate: 0.044 },
  { code: 'KGS', symbol: 'с', name: 'Киргизский сом', nameKey: 'currencies.KGS', rate: 6.2 },
  { code: 'GBP', symbol: '£', name: 'Фунт стерлингов', nameKey: 'currencies.GBP', rate: 680 },
  { code: 'AED', symbol: 'د.إ', name: 'Дирхам ОАЭ', nameKey: 'currencies.AED', rate: 147 },
];

/** Каталог для добавления новой валюты вручную. */
export const CURRENCY_CATALOG: Array<Omit<CurrencyDef, 'rate'>> = [
  { code: 'AMD', symbol: '֏', name: 'Армянский драм' },
  { code: 'AUD', symbol: 'A$', name: 'Австралийский доллар' },
  { code: 'AZN', symbol: '₼', name: 'Азербайджанский манат' },
  { code: 'BGN', symbol: 'лв', name: 'Болгарский лев' },
  { code: 'BYN', symbol: 'Br', name: 'Белорусский рубль' },
  { code: 'CAD', symbol: 'C$', name: 'Канадский доллар' },
  { code: 'CHF', symbol: '₣', name: 'Швейцарский франк' },
  { code: 'CZK', symbol: 'Kč', name: 'Чешская крона' },
  { code: 'DKK', symbol: 'kr', name: 'Датская крона' },
  { code: 'GEL', symbol: '₾', name: 'Грузинский лари' },
  { code: 'HUF', symbol: 'Ft', name: 'Венгерский форинт' },
  { code: 'ILS', symbol: '₪', name: 'Израильский шекель' },
  { code: 'INR', symbol: '₹', name: 'Индийская рупия' },
  { code: 'JPY', symbol: '¥', name: 'Японская иена' },
  { code: 'KRW', symbol: '₩', name: 'Южнокорейская вона' },
  { code: 'KWD', symbol: 'د.ك', name: 'Кувейтский динар' },
  { code: 'MDL', symbol: 'L', name: 'Молдавский лей' },
  { code: 'MNT', symbol: '₮', name: 'Монгольский тугрик' },
  { code: 'NOK', symbol: 'kr', name: 'Норвежская крона' },
  { code: 'PLN', symbol: 'zł', name: 'Польский злотый' },
  { code: 'QAR', symbol: 'ر.ق', name: 'Катарский риал' },
  { code: 'RON', symbol: 'lei', name: 'Румынский лей' },
  { code: 'RSD', symbol: 'дин', name: 'Сербский динар' },
  { code: 'SAR', symbol: 'ر.س', name: 'Саудовский риял' },
  { code: 'SEK', symbol: 'kr', name: 'Шведская крона' },
  { code: 'THB', symbol: '฿', name: 'Тайский бат' },
  { code: 'UAH', symbol: '₴', name: 'Украинская гривна' },
  { code: 'VND', symbol: '₫', name: 'Вьетнамский донг' },
];

const expenseSeed: Array<[string, string, string]> = [
  ['food', 'Продукты', '🛒'],
  ['cafe', 'Кафе и рестораны', '☕'],
  ['transport', 'Транспорт', '🚌'],
  ['housing', 'Жильё', '🏠'],
  ['utilities', 'Коммуналка', '💡'],
  ['telecom', 'Связь и интернет', '📱'],
  ['health', 'Здоровье', '💊'],
  ['clothes', 'Одежда', '👕'],
  ['fun', 'Развлечения', '🎮'],
  ['family', 'Семья и дети', '🧸'],
  ['education', 'Образование', '📚'],
  ['gifts', 'Подарки', '🎁'],
  ['travel', 'Путешествия', '✈️'],
  ['beauty', 'Красота', '💅'],
  ['subs', 'Подписки', '🔄'],
  ['other_expense', 'Прочее', '📦'],
];

const incomeSeed: Array<[string, string, string]> = [
  ['salary', 'Зарплата', '💰'],
  ['freelance', 'Фриланс', '💻'],
  ['gift_in', 'Подарки', '🎁'],
  ['sale', 'Продажа', '🏷️'],
  ['interest', 'Проценты', '🏦'],
  ['other_income', 'Прочее', '➕'],
];

export function defaultCategories(): Category[] {
  const expenses: Category[] = expenseSeed.map(([id, name, icon], i) => ({
    id: `exp_${id}`,
    name,
    nameKey: `categories.${id}`,
    icon: iconForCategoryId(`exp_${id}`, icon),
    color: categoryPalette[i % categoryPalette.length],
    type: 'expense',
  }));
  const incomes: Category[] = incomeSeed.map(([id, name, icon], i) => ({
    id: `inc_${id}`,
    name,
    nameKey: `categories.${id}`,
    icon: iconForCategoryId(`inc_${id}`, icon),
    color: categoryPalette[(i + 4) % categoryPalette.length],
    type: 'income',
  }));
  return [...expenses, ...incomes];
}

/** Счета, которые создаются автоматически: банковский и наличные. */
export function defaultAccounts(currency: string): Account[] {
  return [
    {
      id: 'main',
      name: 'Основной',
      icon: iconForAccount('main'),
      emoji: '💳',
      color: '#4F46E5',
      currency,
      initialBalance: 0,
      archived: false,
    },
    {
      id: 'cash',
      name: 'Наличные',
      icon: iconForAccount('cash'),
      emoji: '💵',
      color: '#10B981',
      currency,
      initialBalance: 0,
      archived: false,
    },
  ];
}

/** Идемпотентно: если счёта нет ни одного — создаём стандартные, иначе не трогаем. */
export function ensureDefaultAccounts(accounts: Account[], currency: string): Account[] {
  return accounts.length > 0 ? accounts : defaultAccounts(currency);
}

export function makeInitialData(): AppData {
  return {
    version: 5,
    transactions: [],
    categories: defaultCategories(),
    settings: {
      baseCurrency: 'KZT',
      currencies: DEFAULT_CURRENCIES.map((c) => ({ ...c })),
      reminder: { enabled: false, hour: 20, minute: 0 },
      digest: { enabled: false, hour: 21, minute: 0 },
      language: 'system',
    },
    budgets: {},
    recurring: [],
    accounts: defaultAccounts('KZT'),
    transfers: [],
    goals: [],
    debts: [],
    workDays: [],
    subscriptions: [],
  };
}

/** Счёт по умолчанию — к нему привязываются старые операции. */
export function defaultAccount(currency: string, name = 'Основной'): Account {
  return {
    id: 'main',
    name,
    emoji: '💳',
    color: '#4F46E5',
    currency,
    initialBalance: 0,
    archived: false,
  };
}

export const FALLBACK_CURRENCY: CurrencyDef = {
  code: 'KZT',
  symbol: '₸',
  name: 'Казахстанский тенге',
  rate: 1,
};
