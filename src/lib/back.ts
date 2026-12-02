/**
 * Чистая логика обработки системной кнопки/жеста «Назад» на Android.
 *
 * Порядок (сверху вниз):
 *  1. открытые слои внутри формы (пикер, календарь) — обрабатываются локально
 *     компонентами, которые их открыли; сюда они не попадают;
 *  2. слои приложения: открытый экран-оверлей → открытая форма операции;
 *  3. вкладка не «Главная» → переход на «Главную»;
 *  4. «Главная»: первое нажатие — подсказка, второе в течение 2 секунд — выход.
 */

export type BackAction =
  | { type: 'closeLayer'; layer: string }
  | { type: 'confirmDiscard'; layer: string }
  | { type: 'switchTab'; tab: 'home' }
  | { type: 'confirmExit' }
  | { type: 'exit' };

export interface BackState {
  /** Открытые слои снизу вверх: последний — самый верхний. */
  layers: string[];
  /** Активная вкладка нижнего меню. */
  tab: string;
  /** Слои с несохранённым вводом — перед закрытием нужно подтверждение. */
  dirtyLayers?: string[];
  /** Первое нажатие на «Главной» уже было (в пределах 2 секунд). */
  exitArmed: boolean;
}

export function resolveBack(state: BackState): BackAction {
  const top =
    state.layers.length > 0 ? state.layers[state.layers.length - 1] : null;

  if (top) {
    const dirty = state.dirtyLayers?.includes(top) ?? false;
    return dirty
      ? { type: 'confirmDiscard', layer: top }
      : { type: 'closeLayer', layer: top };
  }

  if (state.tab !== 'home') {
    return { type: 'switchTab', tab: 'home' };
  }

  return state.exitArmed ? { type: 'exit' } : { type: 'confirmExit' };
}

/** Собирает стек слоёв: экран-оверлей, затем форма операции поверх него. */
export function buildBackLayers(
  overlay: string | null,
  sheetOpen: boolean,
): string[] {
  const layers: string[] = [];
  if (overlay) layers.push(`overlay:${overlay}`);
  if (sheetOpen) layers.push('sheet');
  return layers;
}

/** Сколько миллисекунд действует «нажмите ещё раз для выхода». */
export const EXIT_HINT_MS = 2000;
