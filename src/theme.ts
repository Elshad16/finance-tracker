import { StyleSheet } from 'react-native';

import { lightPalette, type Palette } from './theme/palettes';

export { categoryPalette, font, radius, spacing } from './theme/tokens';

export type { Palette };

let current: Palette = lightPalette;

export function getPalette(): Palette {
  return current;
}

/** Переключает активную палитру. Стили и цвета подхватят её при следующем рендере. */
export function setPalette(next: Palette): void {
  current = next;
}

/**
 * `colors.text` и т.п. всегда возвращают значение активной палитры,
 * поэтому инлайновые цвета не нужно переписывать при смене темы.
 */
export const colors: Palette = new Proxy({} as Palette, {
  get(_target, prop: string) {
    return (current as unknown as Record<string, unknown>)[prop];
  },
  has(_target, prop) {
    return prop in current;
  },
  ownKeys() {
    return Reflect.ownKeys(current);
  },
  getOwnPropertyDescriptor() {
    return { enumerable: true, configurable: true };
  },
});

/**
 * Создаёт StyleSheet, который пересобирается при смене палитры.
 * Позволяет писать стили как обычно: themedStyles((colors) => ({...})).
 */
export function themedStyles<const T extends Record<string, unknown>>(
  factory: (colors: Palette) => T,
): T {
  let cachedFor: Palette | null = null;
  let sheet: unknown = null;

  const ensure = (): Record<string, unknown> => {
    if (cachedFor !== current || sheet === null) {
      sheet = StyleSheet.create(factory(current) as never);
      cachedFor = current;
    }
    return sheet as Record<string, unknown>;
  };

  return new Proxy({} as T, {
    get(_target, prop) {
      return ensure()[prop as string];
    },
    has(_target, prop) {
      return prop in ensure();
    },
    ownKeys() {
      return Reflect.ownKeys(ensure());
    },
    getOwnPropertyDescriptor() {
      return { enumerable: true, configurable: true };
    },
  });
}
