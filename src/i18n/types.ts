export type Language = 'ru' | 'kk' | 'en';
export type LanguageSetting = 'system' | Language;

/** Расширяет литеральные строки словаря до string, сохраняя структуру ключей. */
export type DeepString<T> = {
  [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends readonly string[]
      ? readonly string[]
      : DeepString<T[K]>;
};

export type Dictionary = DeepString<import('./ru').RuDictionary>;
