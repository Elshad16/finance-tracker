export interface DonutInput {
  id: string;
  value: number;
  color: string;
}

export interface DonutOptions {
  /** Сколько крупнейших сегментов показывать (по умолчанию 6). */
  maxSegments?: number;
  /** Доля, ниже которой сегмент уходит в «Другое» (по умолчанию 3%). */
  minShare?: number;
  /** Зазор между сегментами в градусах (по умолчанию 3°). */
  gapDeg?: number;
  otherId?: string;
  otherColor?: string;
}

export interface DonutSegment {
  id: string;
  color: string;
  value: number;
  /** Процент от общей суммы (0..100). */
  percent: number;
  startAngle: number;
  endAngle: number;
  isOther: boolean;
}

/**
 * Считает сегменты кольцевой диаграммы: сортирует по убыванию, оставляет до
 * `maxSegments` крупнейших, всё меньше `minShare` и остальные объединяет в
 * «Другое». Углы в градусах, 0° — на 12 часах, по часовой стрелке.
 *
 * Зазор добавляется перед каждым сегментом (включая первый), поэтому
 * сумма «зазоры + дуги» ровно 360°. Для единственной категории зазоров нет —
 * полное кольцо без ошибки дуги 360°.
 */
export function buildDonutSegments(
  inputs: DonutInput[],
  options: DonutOptions = {},
): DonutSegment[] {
  const {
    maxSegments = 6,
    minShare = 0.03,
    gapDeg = 3,
    otherId = 'other',
    otherColor = '#94A3B8',
  } = options;

  const positive = inputs
    .filter((item) => Number.isFinite(item.value) && item.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];

  const top: DonutInput[] = [];
  let otherValue = 0;
  positive.forEach((item, index) => {
    const share = item.value / total;
    if (index < maxSegments && share >= minShare) top.push(item);
    else otherValue += item.value;
  });

  const items: DonutInput[] =
    otherValue > 0
      ? [...top, { id: otherId, value: otherValue, color: otherColor }]
      : top;

  const count = items.length;
  if (count === 1) {
    return [
      {
        id: items[0].id,
        color: items[0].color,
        value: items[0].value,
        percent: 100,
        startAngle: 0,
        endAngle: 360,
        isOther: items[0].id === otherId,
      },
    ];
  }

  const gap = Math.max(0, gapDeg);
  const gapTotal = gap * count;
  // Отрицательные значения после вычитания зазоров невозможны: зазоры малы.
  const available = Math.max(0, 360 - gapTotal);

  let cursor = 0;
  const segments: DonutSegment[] = items.map((item) => {
    const sweep = (item.value / total) * available;
    const startAngle = cursor + gap;
    const endAngle = startAngle + sweep;
    cursor = endAngle;
    return {
      id: item.id,
      color: item.color,
      value: item.value,
      percent: (item.value / total) * 100,
      startAngle,
      endAngle,
      isOther: item.id === otherId,
    };
  });

  return segments;
}

/** Середина дуги сегмента в градусах. */
export function segmentMidAngle(segment: DonutSegment): number {
  return (segment.startAngle + segment.endAngle) / 2;
}
