import {
  buildDigestText,
  buildNeutralDigestText,
  type DigestNumbers,
} from '../src/lib/digest';
import { setLanguage, t } from '../src/i18n';
import { formatMoney } from '../src/lib/money';

setLanguage('ru');

const currency = { symbol: '₸' };
const format = (amount: number) => formatMoney(amount, currency);

const base: DigestNumbers = {
  expenses: 1000,
  incomes: 2000,
  budgetLeft: null,
  hasRecords: true,
  currency,
};

describe('текст ежедневной сводки', () => {
  it('без записей — нейтральная строка', () => {
    expect(
      buildDigestText({ ...base, hasRecords: false }, { format, t }),
    ).toBe(t('digest.noRecords'));
  });

  it('с записями: расходы и доходы', () => {
    expect(buildDigestText(base, { format, t })).toBe(
      t('digest.withRecords', {
        expenses: format(1000),
        incomes: format(2000),
      }),
    );
  });

  it('с бюджетом добавляет остаток', () => {
    expect(buildDigestText({ ...base, budgetLeft: 3500 }, { format, t })).toBe(
      t('digest.withBudget', {
        expenses: format(1000),
        incomes: format(2000),
        left: format(3500),
      }),
    );
  });

  it('отрицательный остаток бюджета показывается как 0', () => {
    expect(buildDigestText({ ...base, budgetLeft: -500 }, { format, t })).toBe(
      t('digest.withBudget', {
        expenses: format(1000),
        incomes: format(2000),
        left: format(0),
      }),
    );
  });

  it('нейтральный текст для дальних дней', () => {
    expect(buildNeutralDigestText({ t })).toBe(t('digest.neutral'));
  });
});
