import { setLanguage, t } from '../src/i18n';
import { categoryName, currencyName } from '../src/i18n/labels';
import { defaultCategories } from '../src/lib/defaults';
import type { Category } from '../src/types';

const makeCategory = (overrides: Partial<Category> = {}): Category => ({
  id: 'exp_transport',
  name: 'Транспорт',
  color: '#60A5FA',
  type: 'expense',
  icon: 'car',
  ...overrides,
});

const hasLatin = (value: string) => /[a-z]/i.test(value);

describe('названия категорий и валют', () => {
  afterAll(() => setLanguage('ru'));

  it('стандартные категории переводятся на выбранный язык без технических слов', () => {
    const categories = defaultCategories();
    const transport = categories.find((category) => category.id === 'exp_transport');

    setLanguage('ru');
    expect(categoryName(transport)).toBe(t('categories.transport'));
    expect(hasLatin(categoryName(transport))).toBe(false);

    setLanguage('en');
    expect(categoryName(transport)).toBe(t('categories.transport'));
    expect(categoryName(transport)).toMatch(/transport/i);

    setLanguage('kk');
    expect(categoryName(transport)).toBe(t('categories.transport'));

    setLanguage('ru');
  });

  it('отрезает прилипшее техническое английское слово у стандартной категории', () => {
    setLanguage('ru');
    expect(
      categoryName(makeCategory({ name: 'Транспорт transport', nameKey: undefined })),
    ).toBe('Транспорт');
    expect(
      categoryName(makeCategory({ id: 'exp_food', name: 'Еда food', nameKey: undefined })),
    ).toBe('Еда');
    expect(
      categoryName(
        makeCategory({ id: 'exp_shopping', name: 'Покупки shopping', nameKey: undefined }),
      ),
    ).toBe('Покупки');
    expect(
      categoryName(
        makeCategory({ id: 'exp_taxi', name: 'Такси car', nameKey: undefined }),
      ),
    ).toBe('Такси');
  });

  it('если перевода нет, показывается очищенное имя, а не ключ', () => {
    setLanguage('ru');
    const legacy = makeCategory({
      id: 'exp_food',
      name: 'Еда food',
      nameKey: 'categories.legacyUnknown',
    });
    expect(categoryName(legacy)).toBe('Еда');
    expect(categoryName(legacy)).not.toContain('categories.');
  });

  it('пользовательские категории не трогаем', () => {
    setLanguage('ru');
    expect(
      categoryName(makeCategory({ id: 'custom_1', name: 'Glow Salon', nameKey: undefined })),
    ).toBe('Glow Salon');
    expect(
      categoryName(makeCategory({ id: 'custom_2', name: 'Мой car', nameKey: undefined })),
    ).toBe('Мой car');
    expect(
      categoryName(makeCategory({ id: 'custom_3', name: 'Транспорт', nameKey: undefined })),
    ).toBe('Транспорт');
  });

  it('пустая категория — локализованная заглушка', () => {
    setLanguage('ru');
    expect(categoryName(undefined)).toBe(t('common.noCategory'));
    setLanguage('en');
    expect(categoryName(null)).toBe(t('common.noCategory'));
  });

  it('названия стандартных валют локализованы', () => {
    const currency = { name: 'Казахстанский тенге', nameKey: 'currencies.KZT' };
    setLanguage('ru');
    expect(currencyName(currency)).toBe(t('currencies.KZT'));
    setLanguage('en');
    expect(currencyName(currency)).toBe(t('currencies.KZT'));
    expect(currencyName({ name: 'Моя валюта' })).toBe('Моя валюта');
  });
});
