import {
  PDF_BACKUP_PREFIX,
  PDF_BACKUP_SUFFIX,
  base64ToUtf8,
  buildReportHtml,
  embedBackupInPdf,
  extractBackupFromPdf,
  fnv1a32,
  makeBackupEnvelope,
  utf8ToBase64,
  type BackupEnvelope,
  type ExtractResult,
  type ReportLabels,
  type ReportModel,
} from '../src/lib/pdf';

// ---------------------------------------------------------------------------
// Фикстуры отчёта
// ---------------------------------------------------------------------------

const ruLabels: ReportLabels = {
  title: 'Финансовый отчёт',
  period: 'Период',
  income: 'Доходы',
  expense: 'Расходы',
  balance: 'Баланс',
  byCategories: 'Расходы по категориям',
  operations: 'Операции',
  accounts: 'Счета',
  note: 'Комментарий',
  noNote: 'Без комментария',
  date: 'Дата',
  category: 'Категория',
  amount: 'Сумма',
  empty: 'Пока нет данных',
};

const enLabels: ReportLabels = {
  title: 'Finance report',
  period: 'Period',
  income: 'Income',
  expense: 'Expenses',
  balance: 'Balance',
  byCategories: 'Expenses by category',
  operations: 'Transactions',
  accounts: 'Accounts',
  note: 'Note',
  noNote: 'No note',
  date: 'Date',
  category: 'Category',
  amount: 'Amount',
  empty: 'No data yet',
};

const kkLabels: ReportLabels = {
  title: 'Қаржы есебі',
  period: 'Кезең',
  income: 'Кірістер',
  expense: 'Шығыстар',
  balance: 'Баланс',
  byCategories: 'Санаттар бойынша шығыстар',
  operations: 'Операциялар',
  accounts: 'Шоттар',
  note: 'Ескерту',
  noNote: 'Ескерту жоқ',
  date: 'Күні',
  category: 'Санат',
  amount: 'Сома',
  empty: 'Деректер жоқ',
};

function makeModel(overrides: Partial<ReportModel> = {}): ReportModel {
  return {
    periodStart: '01.05.2025',
    periodEnd: '31.05.2025',
    incomeText: '120 000,00 ₸',
    expenseText: '80 500,00 ₸',
    balanceText: '39 500,00 ₸',
    baseSymbol: '₸',
    categories: [
      { name: 'Транспорт', totalText: '12 000,00 ₸', percentText: '15%', color: '#4F46E5' },
      { name: 'Продукты', totalText: '30 000,00 ₸', percentText: '37%', color: '#10B981' },
    ],
    transactions: [
      {
        date: '03.05.2025',
        category: 'Транспорт',
        note: 'Такси',
        amountText: '−2 500,00 ₸',
        negative: true,
      },
      {
        date: '04.05.2025',
        category: 'Зарплата',
        note: '',
        amountText: '+50 000,00 ₸',
        negative: false,
      },
    ],
    accounts: [
      { name: 'Основной счёт', balanceText: '39 500,00 ₸' },
      { name: 'Наличные', balanceText: '5 000,00 ₸' },
    ],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// HTML-отчёт
// ---------------------------------------------------------------------------

describe('buildReportHtml: документ и стили', () => {
  it('собирает самодостаточный HTML-документ с UTF-8 и языком', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toMatch(/<html lang="ru">/);
    expect(html).toContain('<title>Финансовый отчёт</title>');
    expect(html).toContain('<style>');
    expect(html.trim().endsWith('</html>')).toBe(true);
  });

  it('печатает A4 с полями 16 мм и системным шрифтом без внешних ресурсов', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).toMatch(/@page\s*\{[^}]*size:\s*A4/);
    expect(html).toMatch(/@page\s*\{[^}]*margin:\s*16mm/);
    expect(html).toContain('font-family:');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain('<link');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('@import');
    expect(html).not.toContain('url(');
  });

  it('выводит шапку, период, сводку, категории, операции и счета', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).toContain('01.05.2025');
    expect(html).toContain('31.05.2025');
    expect(html).toContain('01.05.2025 — 31.05.2025');

    expect(html).toContain('120 000,00 ₸');
    expect(html).toContain('80 500,00 ₸');
    expect(html).toContain('39 500,00 ₸');
    expect(html).toContain('<span class="currency-chip">₸</span>');

    expect(html).toContain('Транспорт');
    expect(html).toContain('12 000,00 ₸');
    expect(html).toContain('15%');
    expect(html).toContain('#4F46E5');

    expect(html).toContain('Такси');
    expect(html).toContain('Основной счёт');
    expect(html).toContain('Наличные');
  });

  it('показывает заголовки и подписи всех секций', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    for (const label of [
      ruLabels.title,
      ruLabels.period,
      ruLabels.income,
      ruLabels.expense,
      ruLabels.balance,
      ruLabels.byCategories,
      ruLabels.operations,
      ruLabels.accounts,
      ruLabels.note,
      ruLabels.date,
      ruLabels.category,
      ruLabels.amount,
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain(ruLabels.noNote);
  });

  it('оставляет кириллицу и казахские буквы как есть (UTF-8)', () => {
    const html = buildReportHtml(
      makeModel({
        categories: [
          {
            name: 'Әке, қала, 1 234,50 ₸',
            totalText: '1 234,50 ₸',
            percentText: '5%',
            color: '#4F46E5',
          },
        ],
        transactions: [
          {
            date: '2025-05-05',
            category: 'Әке',
            note: 'Ғажайып өңір — ұлы дала',
            amountText: '1 234,50 ₸',
            negative: false,
          },
        ],
        accounts: [{ name: 'Қазақстан теңгесі', balanceText: '1 234,50 ₸' }],
      }),
      ruLabels,
    );

    expect(html).toContain('Әке, қала, 1 234,50 ₸');
    expect(html).toContain('Ғажайып өңір — ұлы дала');
    expect(html).toContain('Қазақстан теңгесі');
  });
});

describe('buildReportHtml: отрицательные суммы и пустые списки', () => {
  it('красит отрицательный баланс в красный', () => {
    const html = buildReportHtml(makeModel({ balanceText: '−12 000,00 ₸' }), ruLabels);

    expect(html).toMatch(/class="card-value negative">−12 000,00 ₸</);
    expect(html).toMatch(/\.card-value\.negative\s*\{[^}]*color:\s*#dc2626/);
  });

  it('не помечает отрицательным положительный баланс', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).not.toMatch(/class="card-value negative"/);
    expect(html).toContain('class="card-value">39 500,00 ₸</div>');
  });

  it('распознаёт минус и скобочную запись отрицательного баланса', () => {
    const minus = buildReportHtml(makeModel({ balanceText: '-1 000,00 ₸' }), ruLabels);
    expect(minus).toContain('class="card-value negative"');

    const parentheses = buildReportHtml(makeModel({ balanceText: '(1 000,00 ₸)' }), ruLabels);
    expect(parentheses).toContain('class="card-value negative"');
  });

  it('помечает расходы и доходы в таблице операций', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).toContain('class="num amount-expense">−2 500,00 ₸</td>');
    expect(html).toContain('class="num amount-income">+50 000,00 ₸</td>');

    const htmlCss = buildReportHtml(makeModel(), ruLabels);
    expect(htmlCss).toMatch(/\.amount-expense\s*\{[^}]*#dc2626/);
    expect(htmlCss).toMatch(/\.amount-income\s*\{[^}]*#047857/);
  });

  it('вместо пустых таблиц выводит мягкую заглушку empty', () => {
    const html = buildReportHtml(
      makeModel({ categories: [], transactions: [], accounts: [] }),
      ruLabels,
    );

    expect(html).not.toContain('<table');
    expect(html.split(ruLabels.empty).length - 1).toBe(3);
    // Заголовки секций остаются, чтобы было понятно, чего именно нет.
    expect(html).toContain(ruLabels.byCategories);
    expect(html).toContain(ruLabels.operations);
    expect(html).toContain(ruLabels.accounts);
  });

  it('подставляет noNote для пустого и пробельного комментария', () => {
    const html = buildReportHtml(
      makeModel({
        transactions: [
          {
            date: '01.05.2025',
            category: 'Прочее',
            note: '   ',
            amountText: '100,00 ₸',
            negative: true,
          },
        ],
      }),
      ruLabels,
    );

    expect(html).toContain(ruLabels.noNote);
  });

  it('дорисовывает прочерк для отсутствующих краёв периода', () => {
    const both = buildReportHtml(makeModel({ periodStart: null, periodEnd: null }), ruLabels);
    expect(both).toContain('<span class="period-value">—</span>');

    const oneEdge = buildReportHtml(
      makeModel({ periodStart: null, periodEnd: '31.05.2025' }),
      ruLabels,
    );
    expect(oneEdge).toContain('<span class="period-value">— — 31.05.2025</span>');
  });
});

describe('buildReportHtml: экранирование', () => {
  it('экранирует script в комментарии, названиях категорий и счетов', () => {
    const html = buildReportHtml(
      makeModel({
        categories: [
          {
            name: '<script>alert(1)</script>',
            totalText: '<b>1</b>',
            percentText: '5%',
            color: '#111111',
          },
        ],
        transactions: [
          {
            date: '<i>date</i>',
            category: '<script>alert(2)</script>',
            note: '<script>alert(3)</script>',
            amountText: '<script>alert(4)</script>',
            negative: true,
          },
        ],
        accounts: [{ name: '<script>alert(5)</script>', balanceText: '<img src=x onerror=alert(1)>' }],
        periodStart: '<script>alert(6)</script>',
        periodEnd: null,
        baseSymbol: '<script>alert(7)</script>',
      }),
      ruLabels,
    );

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<i>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('экранирует все пять HTML-сущностей в пользовательских строках', () => {
    const html = buildReportHtml(
      makeModel({
        transactions: [
          {
            date: '03.05.2025',
            category: 'Прочее',
            note: `A & B < C > D "quoted" 'single'`,
            amountText: '100,00 ₸',
            negative: true,
          },
        ],
      }),
      ruLabels,
    );

    expect(html).toContain(`A &amp; B &lt; C &gt; D &quot;quoted&quot; &#39;single&#39;`);
  });

  it('экранирует подписи, переданные в labels', () => {
    const html = buildReportHtml(makeModel(), {
      ...ruLabels,
      title: '<script>alert("labels")</script>',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;labels&quot;)&lt;/script&gt;');
  });

  it('не пропускает CSS-инъекцию через цвет категории', () => {
    const html = buildReportHtml(
      makeModel({
        categories: [
          {
            name: 'Вредная',
            totalText: '1,00 ₸',
            percentText: '1%',
            color: 'red; background: url(http://evil.example/x)',
          },
        ],
      }),
      ruLabels,
    );

    expect(html).not.toContain('url(');
    expect(html).not.toContain('evil.example');
    expect(html).toContain('background:#94a3b8');
  });
});

describe('buildReportHtml: печать длинных таблиц', () => {
  it('повторяет шапку таблиц на новых страницах и не рвёт строки', () => {
    const html = buildReportHtml(makeModel(), ruLabels);

    expect(html).toMatch(/thead\s*\{\s*display:\s*table-header-group;?\s*\}/);
    expect(html).toMatch(/tr\s*\{\s*page-break-inside:\s*avoid;?\s*\}/);
    expect(html).toContain('page-break-inside: avoid');
    expect(html).toContain('table-header-group');
  });

  it('выводит длинный список операций без потерь', () => {
    const transactions = Array.from({ length: 100 }, (_, index) => ({
      date: '03.05.2025',
      category: 'Прочее',
      note: `Операция ${index + 1}`,
      amountText: `${index + 1},00 ₸`,
      negative: index % 2 === 0,
    }));
    const html = buildReportHtml(makeModel({ transactions }), ruLabels);

    expect(html).toContain('Операция 1');
    expect(html).toContain('Операция 100');
    expect(html.split('<tr>').length - 1).toBeGreaterThanOrEqual(101); // 1 шапка + 100 строк
  });
});

describe('buildReportHtml: язык документа', () => {
  it('определяет русский, казахский и английский по подписям', () => {
    expect(buildReportHtml(makeModel(), ruLabels)).toMatch(/<html lang="ru">/);
    expect(buildReportHtml(makeModel(), kkLabels)).toMatch(/<html lang="kk">/);
    expect(buildReportHtml(makeModel(), enLabels)).toMatch(/<html lang="en">/);
  });
});

// ---------------------------------------------------------------------------
// Base64 и UTF-8
// ---------------------------------------------------------------------------

describe('base64/UTF-8 без зависимостей', () => {
  it('кодирует кириллицу, казахские буквы и валюту', () => {
    const text = 'Транспорт, әке, 1 234,50 ₸';

    expect(utf8ToBase64(text)).toBe('0KLRgNCw0L3RgdC/0L7RgNGCLCDTmdC60LUsIDEgMjM0LDUwIOKCuA==');
    expect(base64ToUtf8(utf8ToBase64(text))).toBe(text);
  });

  it('поддерживает весь казахский алфавит и ASCII-эталон', () => {
    const kazakh = 'әғқңөұүһіӘҒҚҢӨҰҮҺІ';

    expect(utf8ToBase64('hello')).toBe('aGVsbG8=');
    expect(base64ToUtf8('aGVsbG8=')).toBe('hello');
    expect(base64ToUtf8(utf8ToBase64(kazakh))).toBe(kazakh);
  });

  it('поддерживает эмодзи и суррогатные пары', () => {
    const text = 'Такси 🚀💸 Әке';

    expect(utf8ToBase64('🚀')).toBe('8J+agA==');
    expect(utf8ToBase64('🎉')).toBe('8J+OiQ==');
    expect(base64ToUtf8(utf8ToBase64(text))).toBe(text);
  });

  it('корректно работает с пустой строкой', () => {
    expect(utf8ToBase64('')).toBe('');
    expect(base64ToUtf8('')).toBe('');
  });

  it('игнорирует переносы строк в base64 (как при чтении файла)', () => {
    expect(base64ToUtf8('aGVs\nbG8=')).toBe('hello');
    expect(base64ToUtf8(' aGVsbG8= \r\n')).toBe('hello');
  });

  it('бросает исключение на некорректном base64', () => {
    expect(() => base64ToUtf8('%%%not-base64%%%')).toThrow();
    expect(() => base64ToUtf8('abcde')).toThrow(); // длина 5: остаток 1
  });

  it('не падает на битом UTF-8 внутри base64', () => {
    // 0xff 0xff 0xff — невалидные UTF-8 байты; заменяются на U+FFFD.
    expect(base64ToUtf8('////')).toBe('\uFFFD\uFFFD\uFFFD');
  });
});

describe('fnv1a32', () => {
  it('совпадает с эталонными значениями FNV-1a 32', () => {
    expect(fnv1a32('')).toBe('811c9dc5');
    expect(fnv1a32('a')).toBe('e40c292c');
    expect(fnv1a32('hello')).toBe('4f9f2cab');
    expect(fnv1a32('Привет')).toBe('33db115f');
  });

  it('возвращает 8 hex-символов в нижнем регистре', () => {
    for (const text of ['', 'x', 'Транспорт 1 234,50 ₸', '🚀']) {
      expect(fnv1a32(text)).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it('детерминирован и различает разные строки', () => {
    expect(fnv1a32('Транспорт')).toBe(fnv1a32('Транспорт'));
    expect(fnv1a32('Транспорт')).not.toBe(fnv1a32('Продукты'));
  });
});

// ---------------------------------------------------------------------------
// Конверт и резервный блок в PDF
// ---------------------------------------------------------------------------

interface BackupTestData {
  transactions: Array<{ id: string; amount: number; note: string }>;
  settings: { language: string };
}

const backupData: BackupTestData = {
  transactions: [
    { id: 'tx-1', amount: 2500, note: 'Такси' },
    { id: 'tx-2', amount: 50000, note: 'Аванс' },
  ],
  settings: { language: 'ru' },
};

const PDF_TEXT =
  '%PDF-1.4\n' +
  '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
  '2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n' +
  'trailer\n<< /Root 1 0 R /Size 3 >>\nstartxref\n0\n%%EOF\n';

const pdfBase64 = utf8ToBase64(PDF_TEXT);
const createdAt = '2026-05-05T10:00:00.000Z';
const envelopeBase64 = makeBackupEnvelope(backupData, createdAt);

function parseEnvelope(value: string): Record<string, unknown> {
  return JSON.parse(base64ToUtf8(value)) as Record<string, unknown>;
}

/** PDF с произвольным «сырым» payload вместо конверта — для негативных тестов. */
function pdfWithPayload(payload: string): string {
  return utf8ToBase64(`${PDF_TEXT}\n${PDF_BACKUP_PREFIX}${payload}${PDF_BACKUP_SUFFIX}\n`);
}

function unwrap(result: ExtractResult): Extract<ExtractResult, { ok: true }> {
  if (!result.ok) throw new Error(`ожидался ok, получено: ${result.error}`);
  return result;
}

describe('makeBackupEnvelope', () => {
  it('возвращает base64 от JSON-конверта формата 1', () => {
    const envelope = parseEnvelope(envelopeBase64);

    expect(envelopeBase64).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(envelope.app).toBe('finance-tracker');
    expect(envelope.format).toBe(1);
    expect(envelope.createdAt).toBe(createdAt);
    expect(envelope.checksum).toBe(fnv1a32(JSON.stringify(backupData)));
    expect(envelope.checksum).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(envelope.data)).toBe(JSON.stringify(backupData));
  });

  it('подставляет ISO-время создания, если оно не передано', () => {
    const envelope = JSON.parse(
      base64ToUtf8(makeBackupEnvelope(backupData)),
    ) as unknown as BackupEnvelope;

    expect(envelope.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('сохраняет кириллицу и казахские буквы в данных', () => {
    const data = { note: 'Әке, ғажайып өңір', amount: '1 234,50 ₸' };
    const envelope = parseEnvelope(makeBackupEnvelope(data, createdAt));

    expect(JSON.stringify(envelope.data)).toBe(JSON.stringify(data));
  });

  it('не сериализует undefined', () => {
    expect(() => makeBackupEnvelope(undefined)).toThrow(TypeError);
  });
});

describe('embedBackupInPdf', () => {
  it('дописывает блок после %%EOF и сохраняет исходный PDF префиксом', () => {
    const embedded = embedBackupInPdf(pdfBase64, envelopeBase64);
    const decoded = base64ToUtf8(embedded);

    expect(decoded.startsWith(PDF_TEXT)).toBe(true);
    expect(decoded).toBe(
      `${PDF_TEXT}\n${PDF_BACKUP_PREFIX}${envelopeBase64}${PDF_BACKUP_SUFFIX}\n`,
    );
    expect(decoded.indexOf('%%EOF')).toBeLessThan(decoded.indexOf(PDF_BACKUP_PREFIX));
    // Результат — валидный UTF-8, повторное кодирование даёт те же байты.
    expect(utf8ToBase64(decoded)).toBe(embedded);
  });

  it('бросает исключение, если base64 исходного PDF некорректный', () => {
    expect(() => embedBackupInPdf('%%% не pdf %%%', envelopeBase64)).toThrow();
  });
});

describe('extractBackupFromPdf: успешный сценарий', () => {
  it('извлекает исходные данные из PDF с бэкапом', () => {
    const embedded = embedBackupInPdf(pdfBase64, envelopeBase64);
    const result = unwrap(extractBackupFromPdf(embedded));

    expect(result.format).toBe(1);
    expect(result.createdAt).toBe(createdAt);
    expect(JSON.stringify(result.data)).toBe(JSON.stringify(backupData));
  });

  it('находит блок в настоящем файле с хвостом после маркера', () => {
    const embeddedWithTail = `${base64ToUtf8(
      embedBackupInPdf(pdfBase64, envelopeBase64),
    )}дополнительный хвост после блока\n`;
    const result = unwrap(extractBackupFromPdf(utf8ToBase64(embeddedWithTail)));

    expect(JSON.stringify(result.data)).toBe(JSON.stringify(backupData));
  });

  it('при нескольких блоках берёт последний', () => {
    const secondEnvelope = makeBackupEnvelope({ marker: 'second' }, '2026-06-06T00:00:00.000Z');
    const firstEmbed = embedBackupInPdf(pdfBase64, envelopeBase64);
    const secondEmbed = embedBackupInPdf(firstEmbed, secondEnvelope);
    const result = unwrap(extractBackupFromPdf(secondEmbed));

    expect(JSON.stringify(result.data)).toBe(JSON.stringify({ marker: 'second' }));
    expect(result.createdAt).toBe('2026-06-06T00:00:00.000Z');
  });
});

describe('extractBackupFromPdf: ошибки', () => {
  it('возвращает no-backup, если блока в PDF нет', () => {
    expect(extractBackupFromPdf(pdfBase64)).toEqual({ ok: false, error: 'no-backup' });
    expect(extractBackupFromPdf('')).toEqual({ ok: false, error: 'no-backup' });
  });

  it('возвращает corrupt для битого base64 PDF', () => {
    expect(extractBackupFromPdf('%%% это не base64 %%%')).toEqual({ ok: false, error: 'corrupt' });
    expect(extractBackupFromPdf('abcde')).toEqual({ ok: false, error: 'corrupt' });
  });

  it('возвращает corrupt для битого содержимого конверта', () => {
    expect(extractBackupFromPdf(pdfWithPayload('Это не base64!'))).toEqual({
      ok: false,
      error: 'corrupt',
    });
    expect(extractBackupFromPdf(pdfWithPayload(utf8ToBase64('не json')))).toEqual({
      ok: false,
      error: 'corrupt',
    });
    expect(extractBackupFromPdf(pdfWithPayload(''))).toEqual({ ok: false, error: 'corrupt' });
    expect(extractBackupFromPdf(pdfWithPayload(utf8ToBase64('{"app":')))).toEqual({
      ok: false,
      error: 'corrupt',
    });
  });

  it('возвращает corrupt, если у маркера нет закрывающего суффикса', () => {
    const withoutSuffix = utf8ToBase64(`${PDF_TEXT}\n${PDF_BACKUP_PREFIX}${envelopeBase64}`);
    expect(extractBackupFromPdf(withoutSuffix)).toEqual({ ok: false, error: 'corrupt' });
  });

  it('возвращает checksum, если данные подменены', () => {
    const envelope = parseEnvelope(envelopeBase64);
    (envelope.data as BackupTestData).transactions[0].amount = 999999;
    const tampered = embedBackupInPdf(pdfBase64, utf8ToBase64(JSON.stringify(envelope)));

    expect(extractBackupFromPdf(tampered)).toEqual({ ok: false, error: 'checksum' });
  });

  it('возвращает checksum, если испорчена сама контрольная сумма', () => {
    const envelope = parseEnvelope(envelopeBase64);
    envelope.checksum = '00000000';
    const tampered = embedBackupInPdf(pdfBase64, utf8ToBase64(JSON.stringify(envelope)));

    expect(extractBackupFromPdf(tampered)).toEqual({ ok: false, error: 'checksum' });
  });

  it('возвращает invalid для чужого приложения', () => {
    const envelope = parseEnvelope(envelopeBase64);
    envelope.app = 'other-app';
    const tampered = embedBackupInPdf(pdfBase64, utf8ToBase64(JSON.stringify(envelope)));

    expect(extractBackupFromPdf(tampered)).toEqual({ ok: false, error: 'invalid' });
  });

  it('возвращает invalid для неподдерживаемой версии формата', () => {
    const envelope = parseEnvelope(envelopeBase64);
    envelope.format = 999;
    const tampered = embedBackupInPdf(pdfBase64, utf8ToBase64(JSON.stringify(envelope)));

    expect(extractBackupFromPdf(tampered)).toEqual({ ok: false, error: 'invalid' });
  });

  it('возвращает invalid для JSON без структуры конверта', () => {
    expect(extractBackupFromPdf(pdfWithPayload(utf8ToBase64('[]')))).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(extractBackupFromPdf(pdfWithPayload(utf8ToBase64('null')))).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(extractBackupFromPdf(pdfWithPayload(utf8ToBase64('"строка"')))).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('не падает на мусорных байтах в хвосте PDF', () => {
    const garbage = utf8ToBase64(`${PDF_TEXT}\n${PDF_BACKUP_PREFIX}!!!@@@###${PDF_BACKUP_SUFFIX}\n`);
    expect(extractBackupFromPdf(garbage)).toEqual({ ok: false, error: 'corrupt' });
  });
});
