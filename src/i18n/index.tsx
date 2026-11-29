import React, { createContext, useContext, useMemo } from 'react';

import { en } from './en';
import { kk } from './kk';
import { ru } from './ru';
import type { Dictionary, Language, LanguageSetting } from './types';

export type { Language, LanguageSetting } from './types';

const DICTIONARIES: Record<Language, Dictionary> = { ru, kk, en };

let currentLanguage: Language = 'ru';

function systemLanguage(): Language {
  try {
    // Ленивый require: в тестах нативный модуль может отсутствовать.
    const Localization = require('expo-localization') as {
      getLocales: () => Array<{ languageCode?: string | null }>;
    };
    const code = Localization.getLocales()[0]?.languageCode ?? 'ru';
    if (code === 'kk' || code === 'en' || code === 'ru') return code;
    return 'ru';
  } catch {
    return 'ru';
  }
}

export function resolveLanguage(setting: LanguageSetting | undefined): Language {
  if (setting === 'ru' || setting === 'kk' || setting === 'en') return setting;
  return systemLanguage();
}

export function setLanguage(language: Language): void {
  currentLanguage = language;
}

export function getLanguage(): Language {
  return currentLanguage;
}

function lookup(dictionary: Dictionary, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === 'object'
          ? (acc as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
}

const interpolate = (template: string, params?: Record<string, string | number>) =>
  params
    ? template.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
        String(params[name] ?? ''),
      )
    : template;

export function translate(
  language: Language,
  key: string,
  params?: Record<string, string | number>,
): string {
  const raw = lookup(DICTIONARIES[language], key) ?? lookup(ru, key);
  if (typeof raw !== 'string') {
    if (__DEV__) console.warn(`i18n: отсутствует ключ "${key}"`);
    return key;
  }
  return interpolate(raw, params);
}

/** Массив строк по ключу (месяцы, дни недели). */
export function translateList(language: Language, key: string): string[] {
  const raw = lookup(DICTIONARIES[language], key) ?? lookup(ru, key);
  return Array.isArray(raw) ? (raw as string[]) : [];
}

export function pluralIndex(language: Language, count: number): number {
  const abs = Math.abs(count);
  if (language === 'ru') {
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return 0;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 1;
    return 2;
  }
  // Казахский и английский: одна форма для 1, вторая для остальных.
  return abs === 1 ? 0 : 1;
}

/** Выбирает форму множественного числа из строки вида «запись|записи|записей». */
export function pluralWord(language: Language, key: string, count: number): string {
  const forms = translate(language, key).split('|');
  return forms[Math.min(pluralIndex(language, count), forms.length - 1)];
}

/** Для не-React кода (уведомления, бэкапы). */
export function t(key: string, params?: Record<string, string | number>): string {
  return translate(currentLanguage, key, params);
}

export function tList(key: string): string[] {
  return translateList(currentLanguage, key);
}

export function p(key: string, count: number): string {
  return pluralWord(currentLanguage, key, count);
}

interface I18nContextValue {
  language: Language;
  setting: LanguageSetting;
}

const I18nContext = createContext<I18nContextValue>({ language: 'ru', setting: 'ru' });

export function I18nProvider({
  setting,
  children,
}: {
  setting?: LanguageSetting;
  children: React.ReactNode;
}) {
  const language = resolveLanguage(setting);
  setLanguage(language);
  const value = useMemo<I18nContextValue>(
    () => ({ language, setting: setting ?? 'system' }),
    [language, setting],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  const { language } = useContext(I18nContext);
  return useMemo(
    () => ({
      language,
      t: (key: string, params?: Record<string, string | number>) =>
        translate(language, key, params),
      p: (key: string, count: number) => pluralWord(language, key, count),
      list: (key: string) => translateList(language, key),
    }),
    [language],
  );
}
