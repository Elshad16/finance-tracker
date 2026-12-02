import {
  CATEGORY_ICONS,
  DEFAULT_ACCOUNT_ICONS,
  DEFAULT_CATEGORY_ICONS,
  iconForAccount,
  iconForCategoryId,
  iconFromEmoji,
  isValidIconKey,
  normalizeIcon,
} from '../src/lib/icons';
import { defaultAccounts, defaultCategories } from '../src/lib/defaults';
import { sanitizeAppData } from '../src/store/sanitize';

describe('линейные иконки', () => {
  it('у стандартных категорий валидные ключи иконок', () => {
    const categories = defaultCategories();
    expect(categories.length).toBeGreaterThan(10);
    for (const category of categories) {
      expect(isValidIconKey(category.icon)).toBe(true);
    }
    expect(defaultCategories().find((c) => c.id === 'exp_food')?.icon).toBe('cart');
    expect(defaultCategories().find((c) => c.id === 'inc_salary')?.icon).toBe('cash');
  });

  it('у счетов по умолчанию валидные иконки', () => {
    const accounts = defaultAccounts('KZT');
    for (const account of accounts) {
      expect(isValidIconKey(account.icon)).toBe(true);
    }
    expect(DEFAULT_ACCOUNT_ICONS.main).toBe('card');
    expect(DEFAULT_ACCOUNT_ICONS.cash).toBe('cash');
  });

  it('набор достаточно большой и без дублей', () => {
    expect(CATEGORY_ICONS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CATEGORY_ICONS).size).toBe(CATEGORY_ICONS.length);
  });

  it('миграция эмодзи → ключ, неизвестное → нейтральная', () => {
    expect(iconFromEmoji('🛒')).toBe('cart');
    expect(iconFromEmoji('💳')).toBe('card');
    expect(iconFromEmoji('🤝')).toBe('handshake');
    expect(iconFromEmoji('🎁')).toBe('gift');
    expect(iconFromEmoji('🚀')).toBeNull();
    expect(normalizeIcon('food')).toBe('food');
    expect(normalizeIcon('🍕')).toBe('food');
    expect(normalizeIcon('неизвестно')).toBe('tag');
    expect(normalizeIcon(undefined, '⭐')).toBe('star');
    expect(iconForCategoryId('exp_food')).toBe('cart');
    expect(iconForCategoryId('exp_custom', '✈️')).toBe('plane');
    expect(iconForAccount('main')).toBe('card');
    expect(iconForAccount('bank', '🏦')).toBe('bank');
  });

  it('sanitize нормализует иконки старых данных, не теряя остальное', () => {
    const cleaned = sanitizeAppData({
      categories: [
        {
          id: 'exp_custom',
          name: 'Моя категория',
          icon: '🛒',
          color: '#123456',
          type: 'expense',
        },
        {
          id: 'exp_food',
          name: 'Продукты',
          icon: 'нечто',
          color: '#000000',
          type: 'expense',
        },
      ],
      accounts: [
        {
          id: 'bank',
          name: 'Freedom',
          emoji: '🏦',
          color: '#111111',
          currency: 'KZT',
          initialBalance: 10,
          archived: false,
        },
      ],
      goals: [
        {
          id: 'g',
          name: 'Цель',
          emoji: '🎯',
          color: '#4F46E5',
          targetAmount: 100,
          currency: 'KZT',
          contributions: [],
        },
      ],
      subscriptions: [
        {
          id: 's',
          name: 'Netflix',
          icon: '📦',
          amount: 100,
          currency: 'KZT',
          period: 'month',
          firstPaymentDate: '2026-11-01',
          categoryId: 'exp_food',
          active: true,
          remindDaysBefore: [7, 3],
        },
      ],
    });

    const custom = cleaned.data.categories.find((c) => c.id === 'exp_custom');
    expect(custom?.name).toBe('Моя категория');
    expect(custom?.color).toBe('#123456');
    expect(custom?.icon).toBe('cart');

    const standard = cleaned.data.categories.find((c) => c.id === 'exp_food');
    expect(standard?.icon).toBe('cart');

    const bank = cleaned.data.accounts.find((a) => a.id === 'bank');
    expect(bank?.icon).toBe('bank');

    expect(cleaned.data.goals[0].icon).toBe('target');
    expect(cleaned.data.subscriptions[0].icon).toBe('package');
  });

  it('у системных категорий долгов и подработки — валидные иконки', () => {
    expect(DEFAULT_CATEGORY_ICONS.exp_debt).toBe('handshake');
    expect(DEFAULT_CATEGORY_ICONS.inc_work).toBe('briefcase');
  });
});
