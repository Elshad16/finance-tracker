import type { Category, CurrencyDef } from '../types';
import { t } from './index';

const BUILTIN_ID_RE = /^(exp|inc)_(.+)$/;

/** Технические имена категории: «transport» из exp_transport / categories.transport. */
function technicalNames(category: Category): string[] {
  const names = new Set<string>();
  const byId = BUILTIN_ID_RE.exec(category.id);
  if (byId) names.add(byId[2].toLowerCase());
  if (category.nameKey) {
    const suffix = category.nameKey.split('.').pop();
    if (suffix) names.add(suffix.toLowerCase());
  }
  return [...names];
}

/**
 * У стандартных категорий в названии могло «прилипнуть» техническое английское
 * слово (например, «Транспорт transport» после импорта старых данных):
 * отрезаем хвостовое латинское слово, если оно совпадает с техническим именем
 * категории или если основа написана не латиницей.
 * Пользовательские категории не трогаем.
 */
function stripTechnicalSuffix(name: string, category: Category): string {
  const trimmed = name.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length < 2) return trimmed;

  const last = parts[parts.length - 1];
  if (!/^[a-z][a-z0-9_]*$/.test(last)) return trimmed;

  const rest = parts.slice(0, -1).join(' ');
  const technical = technicalNames(category);
  const restHasNonAscii = /[^\x00-\x7F]/.test(rest);
  if (technical.includes(last.toLowerCase()) || restHasNonAscii) {
    return rest;
  }
  return trimmed;
}

/** Название категории: стандартные переводятся, пользовательские — как есть. */
export function categoryName(category?: Category | null): string {
  if (!category) return t('common.noCategory');

  if (category.nameKey) {
    const translated = t(category.nameKey);
    /** Если перевода нет, t() возвращает сам ключ — тогда используем name. */
    if (translated && !translated.startsWith('categories.')) {
      return translated;
    }
  }

  const isBuiltin = !!category.nameKey || BUILTIN_ID_RE.test(category.id);
  return isBuiltin ? stripTechnicalSuffix(category.name, category) : category.name;
}

export function currencyName(currency: Pick<CurrencyDef, 'name' | 'nameKey'>): string {
  return currency.nameKey ? t(currency.nameKey) : currency.name;
}
