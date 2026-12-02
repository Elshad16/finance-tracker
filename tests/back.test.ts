import {
  EXIT_HINT_MS,
  buildBackLayers,
  resolveBack,
  type BackState,
} from '../src/lib/back';

const base: BackState = { layers: [], tab: 'home', exitArmed: false };

describe('кнопка «Назад» на Android', () => {
  it('на главной без слоёв просит подтверждение выхода', () => {
    expect(resolveBack(base)).toEqual({ type: 'confirmExit' });
  });

  it('второе нажатие в течение окна закрывает приложение', () => {
    expect(resolveBack({ ...base, exitArmed: true })).toEqual({ type: 'exit' });
  });

  it('на другой вкладке возвращает на главную', () => {
    expect(resolveBack({ ...base, tab: 'stats' })).toEqual({
      type: 'switchTab',
      tab: 'home',
    });
  });

  it('закрывает верхний слой: сначала форму, потом экран', () => {
    const layers = buildBackLayers('debts', true);
    expect(layers).toEqual(['overlay:debts', 'sheet']);
    expect(resolveBack({ ...base, tab: 'stats', layers })).toEqual({
      type: 'closeLayer',
      layer: 'sheet',
    });
    expect(resolveBack({ ...base, layers: ['overlay:debts'] })).toEqual({
      type: 'closeLayer',
      layer: 'overlay:debts',
    });
  });

  it('слой с несохранённым вводом требует подтверждения', () => {
    expect(
      resolveBack({ ...base, layers: ['sheet'], dirtyLayers: ['sheet'] }),
    ).toEqual({ type: 'confirmDiscard', layer: 'sheet' });
  });

  it('грязный слой, но верхний — другой, закрывает верхний без вопросов', () => {
    expect(
      resolveBack({
        ...base,
        layers: ['overlay:debts', 'sheet'],
        dirtyLayers: ['overlay:debts'],
      }),
    ).toEqual({ type: 'closeLayer', layer: 'sheet' });
  });

  it('слои имеют приоритет над вкладкой и выходом', () => {
    expect(
      resolveBack({
        ...base,
        tab: 'settings',
        layers: ['overlay:currencies'],
        exitArmed: true,
      }),
    ).toEqual({ type: 'closeLayer', layer: 'overlay:currencies' });
  });

  it('buildBackLayers: пустой стек без оверлея и формы', () => {
    expect(buildBackLayers(null, false)).toEqual([]);
    expect(buildBackLayers('goals', false)).toEqual(['overlay:goals']);
    expect(buildBackLayers(null, true)).toEqual(['sheet']);
  });

  it('окно подсказки — 2 секунды', () => {
    expect(EXIT_HINT_MS).toBe(2000);
  });
});
