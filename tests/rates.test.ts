import {
  applyAutoRates,
  crossRates,
  mergeRates,
  parseNbkRates,
  snapshotToAutoRates,
} from '../src/lib/rates';
import type { CurrencyDef } from '../src/types';

/** Ответ https://nationalbank.kz/rss/rates_all.xml — структура как в реальном XML. */
const REAL_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
    <channel>
        <generator>Alternate RSS Builder</generator>
        <title>Official exchange rates of National Bank of Republic Kazakhstan</title>
        <link>www.nationalbank.kz</link>
        <description>Official exchange rates of National Bank of Republic Kazakhstan</description>
        <language>ru</language>
        <copyright>www.nationalbank.kz</copyright>
        <item>
            <title>AUD</title>
            <pubDate>03.12.2026</pubDate>
            <description>301.19</description>
            <quant>1</quant>
            <index>DOWN</index>
            <change>-1.54</change>
            <link></link>
        </item>
        <item>
            <title>USD</title>
            <pubDate>03.12.2026</pubDate>
            <description>454.49</description>
            <quant>1</quant>
            <index>DOWN</index>
            <change>-1.09</change>
            <link></link>
        </item>
        <item>
            <title>JPY</title>
            <pubDate>03.12.2026</pubDate>
            <description>282.00</description>
            <quant>100</quant>
            <index>DOWN</index>
            <change>-0.03</change>
            <link></link>
        </item>
        <item>
            <title>UZS</title>
            <pubDate>03.12.2026</pubDate>
            <description>3.79</description>
            <quant>100</quant>
            <index></index>
            <change>0.00</change>
            <link></link>
        </item>
    </channel>
</rss>`;

const currencies: CurrencyDef[] = [
  { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
  { code: 'USD', symbol: '$', name: 'Доллар', rate: 500, manualRate: true },
  { code: 'EUR', symbol: '€', name: 'Евро', rate: 600 },
  { code: 'GBP', symbol: '£', name: 'Фунт', rate: 700 },
];

describe('parseNbkRates: разбор XML Нацбанка РК', () => {
  it('читает title/description/quant и дату из pubDate', () => {
    const parsed = parseNbkRates(REAL_XML);

    expect(parsed.date).toBe('2026-12-03');
    expect(parsed.rates.USD).toBeCloseTo(454.49, 2);
    expect(parsed.rates.AUD).toBeCloseTo(301.19, 2);
    // quant > 1: курс к тенге = description / quant
    expect(parsed.rates.JPY).toBeCloseTo(282 / 100, 6);
    expect(parsed.rates.UZS).toBeCloseTo(3.79 / 100, 6);
    // KZT в XML нет — тенге сам себе база
    expect(parsed.rates.KZT).toBe(1);

    expect(Object.keys(parsed.rates).sort()).toEqual(['AUD', 'JPY', 'KZT', 'USD', 'UZS']);
  });

  it('не зависит от BOM, регистра тегов и лишних пробелов', () => {
    const xml = `\uFEFF<?xml version="1.0"?>
      <RSS><CHANNEL>
        <ITEM>
          <TITLE>  usd  </TITLE>
          <PUBDATE>03.12.2026</PUBDATE>
          <DESCRIPTION>  454,49  </DESCRIPTION>
          <QUANT>1</QUANT>
        </ITEM>
        <ITEM>
          <TITLE><![CDATA[EUR]]></TITLE>
          <DESCRIPTION>493.3</DESCRIPTION>
        </ITEM>
      </CHANNEL></RSS>`;

    const parsed = parseNbkRates(xml);
    expect(parsed.rates.USD).toBeCloseTo(454.49, 2);
    expect(parsed.rates.EUR).toBeCloseTo(493.3, 2);
    expect(parsed.date).toBe('2026-12-03');
    // quant не указан — считаем 1
    expect(parsed.rates.EUR).toBeCloseTo(493.3, 2);
  });

  it('игнорирует нечисловые description и битый quant', () => {
    const xml = `<rss><channel>
      <item><title>USD</title><description>n/a</description><quant>1</quant></item>
      <item><title>EUR</title><description>нет данных</description><quant>1</quant></item>
      <item><title>GBP</title><description>591.61</description><quant>0</quant></item>
      <item><title>RUB</title><description>5.48</description><quant>abc</quant></item>
      <item><title>CNY</title><description>68.24</description><quant>1</quant></item>
    </channel></rss>`;

    const parsed = parseNbkRates(xml);
    expect(parsed.rates).toEqual({ CNY: 68.24, KZT: 1 });
    expect(parsed.rates.USD).toBeUndefined();
    expect(parsed.rates.EUR).toBeUndefined();
    expect(parsed.date).toBeUndefined();
  });

  it('пустой ответ и мусор дают пустой объект rates', () => {
    const garbage: string[] = [
      '',
      '   ',
      '\uFEFF',
      'не xml',
      '<rss><channel></channel></rss>',
      '{"rates":{"USD":1}}',
      '<item></item><item><title>USD</title></item>',
    ];
    for (const xml of garbage) {
      const parsed = parseNbkRates(xml);
      expect(parsed.rates).toEqual({});
      expect(parsed.date).toBeUndefined();
    }
    // Защита от не-строки на входе (испорченный ответ сети).
    expect(parseNbkRates(null as unknown as string).rates).toEqual({});
  });
});

describe('crossRates: кросс-курсы к базовой валюте', () => {
  const nbk = { KZT: 1, USD: 454.49, RUB: 5.48, EUR: 493.3 };

  it('USD/KZT: база — тенге', () => {
    const rates = crossRates(nbk, 'KZT');
    expect(rates.KZT).toBe(1);
    expect(rates.USD).toBeCloseTo(454.49, 6);
    expect(rates.EUR).toBeCloseTo(493.3, 6);
    expect(rates.RUB).toBeCloseTo(5.48, 6);
  });

  it('RUB/USD: база — доллар, базовая валюта всегда 1', () => {
    const rates = crossRates(nbk, 'USD');
    expect(rates.USD).toBe(1);
    expect(rates.RUB).toBeCloseTo(5.48 / 454.49, 10);
    expect(rates.KZT).toBeCloseTo(1 / 454.49, 10);
    expect(rates.EUR).toBeCloseTo(493.3 / 454.49, 10);
  });

  it('не добавляет отсутствующие коды и не падает на неизвестной базе', () => {
    const rates = crossRates(nbk, 'KZT');
    expect(rates.GBP).toBeUndefined();
    expect(rates.JPY).toBeUndefined();
    expect(Object.keys(rates).sort()).toEqual(['EUR', 'KZT', 'RUB', 'USD']);
    expect(crossRates(nbk, 'GBP')).toEqual({});
    expect(crossRates({}, 'KZT')).toEqual({});
  });
});

describe('applyAutoRates: авто-обновление с защитой ручных курсов', () => {
  const auto = { KZT: 1, USD: 454.49, EUR: 493.3 };
  const meta = { source: 'nbk' as const, date: '2026-12-03' };

  it('не перезаписывает manualRate, обновляет остальные', () => {
    const result = applyAutoRates(currencies, auto, 'KZT', meta);

    expect(result.manualKept).toBe(1);
    // ручной курс сохранён
    expect(result.currencies[1].rate).toBe(500);
    expect(result.currencies[1].manualRate).toBe(true);
    // авто-курс НБ РК (не er-api) применился
    expect(result.currencies[2].rate).toBeCloseTo(493.3, 6);
    // валюты нет в источнике — курс не трогаем
    expect(result.currencies[3].rate).toBe(700);
    // базовая
    expect(result.currencies[0].rate).toBe(1);
    // метаданные источника доступны для Settings
    expect(result.meta).toEqual(meta);
  });

  it('снимает ручной флаг с базовой валюты и нормализует код базы', () => {
    const withManualBase: CurrencyDef[] = [
      { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 42, manualRate: true },
      ...currencies.slice(1),
    ];
    const result = applyAutoRates(withManualBase, auto, 'kzt', meta);
    expect(result.currencies[0].rate).toBe(1);
    expect(result.currencies[0].manualRate).toBeUndefined();
    expect(result.manualKept).toBe(1); // только USD
  });

  it('берёт только положительные конечные курсы', () => {
    const dirty = { KZT: 1, EUR: 0, USD: Number.NaN, GBP: -5 } as Record<string, number>;
    const result = applyAutoRates(currencies, dirty, 'KZT', meta);
    expect(result.currencies[2].rate).toBe(600); // EUR не тронут
    expect(result.currencies[3].rate).toBe(700); // GBP не тронут
    expect(result.currencies[1].rate).toBe(500); // USD ручной
  });
});

describe('резервный источник er-api и старый mergeRates', () => {
  it('снимок er-api превращается в кросс-курсы с метаданными', () => {
    const auto = snapshotToAutoRates({
      base: 'KZT',
      rates: { KZT: 1, USD: 0.0022, EUR: 0.00203, BAD: 0 },
      updatedAt: '2026-12-03T08:30:00.000Z',
    });

    expect(auto.source).toBe('er-api');
    expect(auto.date).toBe('2026-12-03');
    expect(auto.rates.KZT).toBe(1);
    expect(auto.rates.USD).toBeCloseTo(1 / 0.0022, 6);
    expect(auto.rates.EUR).toBeCloseTo(1 / 0.00203, 6);
    expect(auto.rates.BAD).toBeUndefined();
  });

  it('mergeRates сохраняет поведение для обычных валют и ручные курсы', () => {
    const merged = mergeRates(currencies, {
      base: 'KZT',
      rates: { KZT: 1, USD: 1 / 454.49, EUR: 1 / 493.3 },
      updatedAt: new Date().toISOString(),
    });

    expect(merged[0].rate).toBe(1);
    expect(merged[1].rate).toBe(500); // manualRate не перезаписан
    expect(merged[2].rate).toBeCloseTo(493.3, 6);
    expect(merged[3].rate).toBe(700); // нет в снимке
  });

  // Сеть в юнит-тестах не мокаем: сама fetch-цепочка (таймаут/fetch) не тестируется.
  // Проверены чистые функции обоих источников: parseNbkRates/crossRates и snapshotToAutoRates.
  it.skip('fetchNbkRates: при сбое НБ РК откатывается на open.er-api.com', () => {});
});
