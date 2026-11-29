import type { Category, CurrencyDef } from '../types';
import { t } from './index';

/** Название категории: стандартные переводятся, пользовательские — как есть. */
export function categoryName(category?: Category | null): string {
  if (!category) return t('common.noCategory');
  return category.nameKey ? t(category.nameKey) : category.name;
}

export function currencyName(currency: Pick<CurrencyDef, 'name' | 'nameKey'>): string {
  return currency.nameKey ? t(currency.nameKey) : currency.name;
}
