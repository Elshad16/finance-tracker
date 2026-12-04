import { buildDonutSegments, segmentMidAngle } from '../src/lib/chart';

const items = [
  { id: 'food', value: 500, color: '#F87171' },
  { id: 'transport', value: 300, color: '#60A5FA' },
  { id: 'fun', value: 200, color: '#34D399' },
];

describe('buildDonutSegments', () => {
  it('пустой ввод и нулевые/отрицательные значения — пусто', () => {
    expect(buildDonutSegments([])).toEqual([]);
    expect(
      buildDonutSegments([
        { id: 'a', value: 0, color: '#000000' },
        { id: 'b', value: -10, color: '#000000' },
      ]),
    ).toEqual([]);
  });

  it('одна категория — полное кольцо без зазоров', () => {
    const segments = buildDonutSegments([{ id: 'food', value: 100, color: '#F00' }]);
    expect(segments).toHaveLength(1);
    expect(segments[0].startAngle).toBe(0);
    expect(segments[0].endAngle).toBe(360);
    expect(segments[0].percent).toBe(100);
  });

  it('сумма дуг и зазоров равна 360°', () => {
    const segments = buildDonutSegments(items);
    const sweeps = segments.reduce(
      (sum, segment) => sum + (segment.endAngle - segment.startAngle),
      0,
    );
    const gaps = 3 * segments.length;
    expect(sweeps + gaps).toBeCloseTo(360, 6);
    expect(segments[segments.length - 1].endAngle).toBeCloseTo(360, 6);
  });

  it('зазор между сегментами около 3°', () => {
    const segments = buildDonutSegments(items);
    const firstGap = segments[0].startAngle;
    const nextGap = segments[1].startAngle - segments[0].endAngle;
    expect(firstGap).toBeCloseTo(3, 6);
    expect(nextGap).toBeCloseTo(3, 6);
  });

  it('проценты соответствуют долям', () => {
    const segments = buildDonutSegments(items);
    const percents = segments.map((segment) => segment.percent);
    expect(percents.reduce((sum, value) => sum + value, 0)).toBeCloseTo(100, 6);
    expect(segments[0].percent).toBeCloseTo(50, 6);
    expect(segments[1].percent).toBeCloseTo(30, 6);
  });

  it('больше 6 категорий: 6 крупнейших + «Другое»', () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: `c${index}`,
      value: 100 - index * 5,
      color: '#999999',
    }));
    const segments = buildDonutSegments(many);
    expect(segments).toHaveLength(7);
    expect(segments[6].isOther).toBe(true);
    expect(segments[6].id).toBe('other');
  });

  it('мелкие категории (<3%) объединяются в «Другое»', () => {
    const withSmall = [
      { id: 'big', value: 980, color: '#111111' },
      { id: 'tiny', value: 10, color: '#222222' },
      { id: 'tiny2', value: 10, color: '#333333' },
    ];
    const segments = buildDonutSegments(withSmall);
    const other = segments.find((segment) => segment.isOther);
    expect(other?.value).toBe(20);
    expect(other?.percent).toBeCloseTo(2, 6);
    expect(segments).toHaveLength(2);
  });

  it('«Другое» не появляется, если всё крупное', () => {
    const segments = buildDonutSegments(items);
    expect(segments.some((segment) => segment.isOther)).toBe(false);
  });

  it('огромные суммы не ломают проценты', () => {
    const segments = buildDonutSegments([
      { id: 'a', value: 1e12, color: '#111111' },
      { id: 'b', value: 1e12, color: '#222222' },
    ]);
    expect(segments[0].percent).toBeCloseTo(50, 6);
    expect(segments[1].endAngle).toBeCloseTo(360, 6);
  });

  it('середина дуги внутри сегмента', () => {
    const segments = buildDonutSegments(items);
    for (const segment of segments) {
      const mid = segmentMidAngle(segment);
      expect(mid).toBeGreaterThan(segment.startAngle);
      expect(mid).toBeLessThan(segment.endAngle);
    }
  });

  it('настраиваемые зазор и порог', () => {
    const custom = buildDonutSegments(items, { gapDeg: 6, minShare: 0.5, maxSegments: 2 });
    expect(custom[0].startAngle).toBeCloseTo(6, 6);
    const sweeps = custom.reduce(
      (sum, segment) => sum + (segment.endAngle - segment.startAngle),
      0,
    );
    expect(sweeps + 6 * custom.length).toBeCloseTo(360, 6);
  });
});
