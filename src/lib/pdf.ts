/**
 * PDF-отчёт и машиночитаемый резервный блок.
 *
 * Модуль намеренно чистый: ни одного импорта react-native/expo и ни одного
 * нативного вызова. Его можно тестировать в Node, а UI-слой (expo-print,
 * expo-file-system) подключает его отдельно.
 *
 * Две задачи:
 * 1. `buildReportHtml` собирает самодостаточный HTML-документ для печати:
 *    A4 с полями 16 мм, только inline CSS и системный шрифт. Никаких внешних
 *    шрифтов, картинок и `url(...)`: Android printEngine не ходит в сеть.
 * 2. Резервный блок в конце PDF: после `%%EOF` дописывается base64-конверт
 *    с данными приложения. Реальные PDF-читалки игнорируют хвост файла,
 *    поэтому документ остаётся валидным, а данные можно извлечь обратно
 *    без доступа к базе приложения.
 *
 * Все динамические строки (заголовки, суммы, имена категорий/счетов,
 * комментарии) экранируются как HTML-entities. Кириллица и казахские буквы
 * при этом остаются обычным UTF-8.
 */

// ---------------------------------------------------------------------------
// Модель отчёта
// ---------------------------------------------------------------------------

export interface ReportCategoryRow {
  name: string;
  totalText: string;
  percentText: string;
  color: string;
}

export interface ReportTransactionRow {
  date: string;
  category: string;
  note: string;
  /** Уже со знаком и валютой, готово к печати. */
  amountText: string;
  negative: boolean;
}

export interface ReportAccountRow {
  name: string;
  balanceText: string;
}

export interface ReportModel {
  /**
   * Начало периода — уже отформатированная строка для показа (например,
   * «01.05.2025»). Модуль не переформатирует её и не зависит от локали:
   * ISO-строка тоже допустима и будет напечатана как есть. `null` — прочерк.
   */
  periodStart: string | null;
  /** Конец периода, по тем же правилам, что и `periodStart`. */
  periodEnd: string | null;
  incomeText: string;
  expenseText: string;
  balanceText: string;
  baseSymbol: string;
  categories: ReportCategoryRow[];
  transactions: ReportTransactionRow[];
  accounts: ReportAccountRow[];
}

export interface ReportLabels {
  title: string;
  period: string;
  income: string;
  expense: string;
  balance: string;
  byCategories: string;
  operations: string;
  accounts: string;
  note: string;
  noNote: string;
  date: string;
  category: string;
  amount: string;
  /**
   * Обязательная заглушка для пустых списков («Пока нет данных»).
   * В отличие от `noNote` описывает отсутствие строк, а не пустой комментарий.
   */
  empty: string;
}

// ---------------------------------------------------------------------------
// HTML-отчёт
// ---------------------------------------------------------------------------

const DASH = '—';

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Приводит значение к строке и экранирует HTML-спецсимволы. Принимает
 * `unknown`, чтобы не падать на случайных JS-вызовах, где в поле модели
 * вместо строки оказалось число.
 */
function escapeHtml(value: unknown): string {
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  return text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

/** Безопасный цвет для цветной метки: hex, rgb()/hsl() или имя цвета. */
function safeColor(value: unknown): string {
  const color = (typeof value === 'string' ? value : '').trim();
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
  if (/^(rgb|rgba|hsl|hsla)\(\s*[\d.,%\s/]+\)$/i.test(color)) return color;
  if (/^[a-z]{3,20}$/i.test(color)) return color;
  return '#94a3b8';
}

/** Отрицательная ли сумма в уже отформатированной строке. */
function isNegativeAmount(value: unknown): boolean {
  const text = (typeof value === 'string' ? value : '').trim();
  if (!text) return false;
  // Минус бывает обычный (-) или типографский (−); в бухгалтерском стиле
  // отрицательное число иногда заключают в скобки.
  return /[-−]/.test(text) || /^\(.*\)$/.test(text);
}

/**
 * Язык документа выводится из самих подписей: казахские буквы → kk,
 * остальная кириллица → ru, иначе en. Отдельного поля для языка в API нет,
 * а `<html lang>` нужен для корректных переносов и доступности.
 */
function detectLanguage(labels: ReportLabels): string {
  const sample = [
    labels.title,
    labels.period,
    labels.income,
    labels.expense,
    labels.balance,
    labels.byCategories,
    labels.operations,
    labels.accounts,
    labels.note,
    labels.noNote,
    labels.date,
    labels.category,
    labels.amount,
    labels.empty,
  ].join(' ');
  if (/[әғқңөұүһі]/i.test(sample)) return 'kk';
  if (/[а-яё]/i.test(sample)) return 'ru';
  return 'en';
}

const REPORT_CSS = `
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.45;
    color: #111827;
    background: #ffffff;
  }
  h1 { margin: 0 0 2mm; font-size: 22pt; line-height: 1.15; }
  h2 { margin: 0 0 3mm; font-size: 13pt; page-break-after: avoid; }
  .header { margin-bottom: 7mm; padding-bottom: 4mm; border-bottom: 2px solid #e5e7eb; }
  .meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2mm 4mm; margin: 0; color: #4b5563; font-size: 10.5pt; }
  .period-label { font-weight: 600; color: #374151; }
  .period-value { font-variant-numeric: tabular-nums; }
  .currency-chip { display: inline-block; padding: 0.4mm 2.4mm; border-radius: 3mm; background: #eef2ff; color: #3730a3; font-size: 9pt; font-weight: 600; }
  .summary { display: flex; gap: 4mm; margin-bottom: 8mm; }
  .card { flex: 1 1 0; min-width: 0; padding: 4mm; border: 1px solid #e5e7eb; border-radius: 3mm; background: #f9fafb; }
  .card-label { margin-bottom: 1.5mm; font-size: 9pt; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #6b7280; }
  .card-value { font-size: 16pt; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
  .card-value.income { color: #047857; }
  .card-value.negative { color: #dc2626; }
  .section { margin-bottom: 7mm; }
  .empty { margin: 0; padding: 4mm; border: 1px dashed #d1d5db; border-radius: 3mm; color: #6b7280; font-style: italic; text-align: center; }
  table { width: 100%; border-collapse: collapse; font-size: 10pt; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  tr { break-inside: avoid; }
  th { padding: 2mm 2.5mm; border-bottom: 1.5px solid #d1d5db; background: #f3f4f6; color: #374151; font-size: 9pt; font-weight: 600; text-align: left; }
  td { padding: 2mm 2.5mm; border-bottom: 1px solid #e5e7eb; vertical-align: top; overflow-wrap: anywhere; }
  tbody tr:last-child td { border-bottom: none; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .dot-cell { width: 8mm; }
  .dot { display: inline-block; width: 3mm; height: 3mm; border-radius: 50%; vertical-align: middle; }
  .note { color: #4b5563; }
  .amount-expense { color: #dc2626; font-weight: 600; }
  .amount-income { color: #047857; font-weight: 600; }
`.trim();

/** Строка периода: «start — end», отсутствующие края заменяются прочерком. */
function formatPeriod(model: ReportModel): string {
  if (model.periodStart == null && model.periodEnd == null) return DASH;
  const start = model.periodStart == null ? DASH : escapeHtml(model.periodStart);
  const end = model.periodEnd == null ? DASH : escapeHtml(model.periodEnd);
  return `${start} — ${end}`;
}

function renderEmpty(emptyText: string): string {
  return `<p class="empty">${emptyText}</p>`;
}

function renderCategories(model: ReportModel, labels: ReportLabels, emptyText: string): string {
  if (model.categories.length === 0) return renderEmpty(emptyText);

  const rows = model.categories
    .map(
      (row) =>
        `<tr><td class="dot-cell"><span class="dot" style="background:${safeColor(
          row.color,
        )}"></span></td><td>${escapeHtml(row.name)}</td><td class="num">${escapeHtml(
          row.totalText,
        )}</td><td class="num">${escapeHtml(row.percentText)}</td></tr>`,
    )
    .join('');

  return `<table class="categories"><thead><tr><th class="dot-cell"></th><th>${escapeHtml(
    labels.category,
  )}</th><th class="num">${escapeHtml(labels.amount)}</th><th class="num">%</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderTransactions(model: ReportModel, labels: ReportLabels, emptyText: string): string {
  if (model.transactions.length === 0) return renderEmpty(emptyText);

  const rows = model.transactions
    .map((row) => {
      const note =
        typeof row.note === 'string' && row.note.trim() !== '' ? row.note : labels.noNote;
      const amountClass = row.negative ? 'amount-expense' : 'amount-income';
      return `<tr><td>${escapeHtml(row.date)}</td><td>${escapeHtml(
        row.category,
      )}</td><td class="note">${escapeHtml(note)}</td><td class="num ${amountClass}">${escapeHtml(
        row.amountText,
      )}</td></tr>`;
    })
    .join('');

  return `<table class="transactions"><thead><tr><th>${escapeHtml(
    labels.date,
  )}</th><th>${escapeHtml(labels.category)}</th><th>${escapeHtml(
    labels.note,
  )}</th><th class="num">${escapeHtml(labels.amount)}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderAccounts(model: ReportModel, labels: ReportLabels, emptyText: string): string {
  if (model.accounts.length === 0) return renderEmpty(emptyText);

  const rows = model.accounts
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.name)}</td><td class="num">${escapeHtml(
          row.balanceText,
        )}</td></tr>`,
    )
    .join('');

  return `<table class="accounts"><thead><tr><th>${escapeHtml(
    labels.accounts,
  )}</th><th class="num">${escapeHtml(labels.balance)}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/**
 * Собирает самодостаточный HTML-документ отчёта.
 *
 * Суммы в модели — уже готовые строки со знаком и валютой: библиотека не
 * форматирует числа и не знает про локали. Отрицательный баланс определяется
 * по минусу в `balanceText` и выделяется красным.
 */
export function buildReportHtml(model: ReportModel, labels: ReportLabels): string {
  const lang = detectLanguage(labels);
  const emptyText = escapeHtml(labels.empty || DASH);
  const negativeBalance = isNegativeAmount(model.balanceText);
  const symbol = typeof model.baseSymbol === 'string' ? model.baseSymbol.trim() : '';
  const currencyChip = symbol
    ? `<span class="currency-chip">${escapeHtml(model.baseSymbol)}</span>`
    : '';

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(labels.title)}</title>
<style>
${REPORT_CSS}
</style>
</head>
<body>
<header class="header">
<h1>${escapeHtml(labels.title)}</h1>
<p class="meta"><span class="period-label">${escapeHtml(labels.period)}:</span> <span class="period-value">${formatPeriod(
    model,
  )}</span>${currencyChip}</p>
</header>
<section class="summary">
<div class="card"><div class="card-label">${escapeHtml(labels.income)}</div><div class="card-value income">${escapeHtml(
    model.incomeText,
  )}</div></div>
<div class="card"><div class="card-label">${escapeHtml(labels.expense)}</div><div class="card-value">${escapeHtml(
    model.expenseText,
  )}</div></div>
<div class="card"><div class="card-label">${escapeHtml(labels.balance)}</div><div class="card-value${
    negativeBalance ? ' negative' : ''
  }">${escapeHtml(model.balanceText)}</div></div>
</section>
<section class="section">
<h2>${escapeHtml(labels.byCategories)}</h2>
${renderCategories(model, labels, emptyText)}
</section>
<section class="section">
<h2>${escapeHtml(labels.operations)}</h2>
${renderTransactions(model, labels, emptyText)}
</section>
<section class="section">
<h2>${escapeHtml(labels.accounts)}</h2>
${renderAccounts(model, labels, emptyText)}
</section>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Base64 и UTF-8 без зависимостей
// ---------------------------------------------------------------------------

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Таблица charCode → индекс base64; -1 для недопустимых символов. */
const BASE64_LOOKUP = (() => {
  const lookup = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    lookup[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return lookup;
})();

function base64ToBytes(input: string): Uint8Array {
  if (typeof input !== 'string') throw new TypeError('base64: ожидалась строка');

  // Переносы строк из файлов допустимы, остальные пробелы тоже игнорируем.
  const clean = input.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new Error('base64: недопустимые символы');
  }

  let padded = clean;
  const remainder = padded.length % 4;
  if (remainder === 1) throw new Error('base64: неверная длина');
  if (remainder !== 0) {
    // Паддинг может отсутствовать — дописываем его сами.
    if (padded.includes('=')) throw new Error('base64: неверная длина с паддингом');
    padded += '='.repeat(4 - remainder);
  }

  const padLength = padded.endsWith('==') ? 2 : padded.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((padded.length / 4) * 3 - padLength);

  let offset = 0;
  for (let i = 0; i < padded.length; i += 4) {
    const i0 = BASE64_LOOKUP[padded.charCodeAt(i)] ?? -1;
    const i1 = BASE64_LOOKUP[padded.charCodeAt(i + 1)] ?? -1;
    const i2 = BASE64_LOOKUP[padded.charCodeAt(i + 2)] ?? -1;
    const i3 = BASE64_LOOKUP[padded.charCodeAt(i + 3)] ?? -1;
    if (i0 < 0 || i1 < 0) throw new Error('base64: недопустимые символы');

    const triple =
      (i0 << 18) | (i1 << 12) | ((i2 < 0 ? 0 : i2) << 6) | (i3 < 0 ? 0 : i3);
    if (offset < bytes.length) bytes[offset++] = (triple >> 16) & 0xff;
    if (offset < bytes.length) bytes[offset++] = (triple >> 8) & 0xff;
    if (offset < bytes.length) bytes[offset++] = triple & 0xff;
  }

  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let chunk = '';

  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasSecond = i + 1 < bytes.length;
    const hasThird = i + 2 < bytes.length;
    const b1 = hasSecond ? bytes[i + 1] ?? 0 : 0;
    const b2 = hasThird ? bytes[i + 2] ?? 0 : 0;

    chunk += BASE64_ALPHABET.charAt(b0 >> 2);
    chunk += BASE64_ALPHABET.charAt(((b0 & 0x03) << 4) | (b1 >> 4));
    chunk += hasSecond ? BASE64_ALPHABET.charAt(((b1 & 0x0f) << 2) | (b2 >> 6)) : '=';
    chunk += hasThird ? BASE64_ALPHABET.charAt(b2 & 0x3f) : '=';

    if (chunk.length >= 8192) {
      chunks.push(chunk);
      chunk = '';
    }
  }

  if (chunk !== '') chunks.push(chunk);
  return chunks.join('');
}

/**
 * Кодирует строку в UTF-8. Суррогатные пары собираются в один code point,
 * одиночные суррогаты заменяются на U+FFFD. TextEncoder не используется:
 * он есть не во всех сборках Hermes.
 */
function utf8Encode(text: string): Uint8Array {
  const bytes: number[] = [];

  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);

    if (code >= 0xd800 && code <= 0xdbff) {
      const low = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      } else {
        code = 0xfffd;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      code = 0xfffd;
    }

    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }

  return new Uint8Array(bytes);
}

/**
 * Декодирует UTF-8 в строку. Некорректные последовательности заменяются
 * на U+FFFD (как TextDecoder без fatal): это важно для извлечения бэкапа из
 * настоящего бинарного PDF, где до ASCII-маркера могут идти любые байты.
 */
function utf8Decode(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const units: number[] = [];

  const flush = () => {
    if (units.length === 0) return;
    chunks.push(String.fromCharCode(...units));
    units.length = 0;
  };

  const at = (index: number): number => (index < bytes.length ? bytes[index] ?? -1 : -1);
  const isContinuation = (byte: number): boolean => byte >= 0x80 && byte <= 0xbf;

  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i] ?? 0;

    if (b0 < 0x80) {
      units.push(b0);
      i += 1;
    } else if (b0 >= 0xc2 && b0 <= 0xdf) {
      const b1 = at(i + 1);
      if (isContinuation(b1)) {
        units.push(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        i += 2;
      } else {
        units.push(0xfffd);
        i += 1;
      }
    } else if (b0 >= 0xe0 && b0 <= 0xef) {
      const b1 = at(i + 1);
      const b2 = at(i + 2);
      const valid =
        isContinuation(b1) &&
        isContinuation(b2) &&
        !(b0 === 0xe0 && b1 < 0xa0) &&
        !(b0 === 0xed && b1 > 0x9f);
      if (valid) {
        units.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
        i += 3;
      } else {
        units.push(0xfffd);
        i += 1;
      }
    } else if (b0 >= 0xf0 && b0 <= 0xf4) {
      const b1 = at(i + 1);
      const b2 = at(i + 2);
      const b3 = at(i + 3);
      const valid =
        isContinuation(b1) &&
        isContinuation(b2) &&
        isContinuation(b3) &&
        !(b0 === 0xf0 && b1 < 0x90) &&
        !(b0 === 0xf4 && b1 > 0x8f);
      if (valid) {
        const code = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
        const shifted = code - 0x10000;
        units.push(0xd800 + (shifted >> 10), 0xdc00 + (shifted & 0x3ff));
        i += 4;
      } else {
        units.push(0xfffd);
        i += 1;
      }
    } else {
      units.push(0xfffd);
      i += 1;
    }

    if (units.length >= 4096) flush();
  }

  flush();
  return chunks.join('');
}

/** UTF-8 строка → base64. */
export function utf8ToBase64(text: string): string {
  return bytesToBase64(utf8Encode(text));
}

/**
 * base64 → UTF-8 строка. Некорректный base64 — исключение; некорректные
 * UTF-8-последовательности внутри заменяются на U+FFFD.
 */
export function base64ToUtf8(base64: string): string {
  return utf8Decode(base64ToBytes(base64));
}

/**
 * FNV-1a 32 бита по UTF-8 байтам строки. Возвращает 8 hex-символов в нижнем
 * регистре. Используется как дешёвая контрольная сумма данных конверта.
 */
export function fnv1a32(text: string): string {
  const bytes = utf8Encode(text);
  let hash = 0x811c9dc5;

  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------------------
// Машиночитаемый резервный блок в конце PDF
// ---------------------------------------------------------------------------

/**
 * Маркеры блока. Лежат в хвосте PDF после `%%EOF`: читалки его игнорируют,
 * а мы находим маркеры в тексте файла.
 */
export const PDF_BACKUP_PREFIX = '%FINANCE-TRACKER-BACKUP:';
export const PDF_BACKUP_SUFFIX = ':END';

export interface BackupEnvelope {
  app: 'finance-tracker';
  format: number;
  /** FNV-1a 32 от `JSON.stringify(data)`. */
  checksum: string;
  createdAt: string;
  data: unknown;
}

/**
 * Готовит base64-конверт с данными. Внутри — UTF-8 JSON:
 * `{ app, format: 1, checksum, createdAt, data }`.
 */
export function makeBackupEnvelope(data: unknown, createdAt?: string): string {
  const payloadJson = JSON.stringify(data);
  if (typeof payloadJson !== 'string') {
    throw new TypeError('makeBackupEnvelope: data не сериализуется в JSON');
  }

  const envelope: BackupEnvelope = {
    app: 'finance-tracker',
    format: 1,
    checksum: fnv1a32(payloadJson),
    createdAt: createdAt ?? new Date().toISOString(),
    data,
  };

  return utf8ToBase64(JSON.stringify(envelope));
}

/**
 * Дописывает base64-конверт в конец PDF (после `%%EOF`):
 * `pdf + "\n" + PREFIX + envelopeBase64 + SUFFIX + "\n"`, затем base64.
 *
 * Байты PDF декодируются именно в байты, а не в UTF-8-строку: настоящий PDF
 * бинарный, и текстовое перекодирование исказило бы его поток. Для PDF,
 * которые являются валидным UTF-8 (в том числе тестовых «%PDF-1.4…%%EOF»),
 * результат побайтово совпадает с описанной схемой.
 */
export function embedBackupInPdf(pdfBase64: string, envelopeBase64: string): string {
  const pdfBytes = base64ToBytes(pdfBase64);
  const marker = utf8Encode(`\n${PDF_BACKUP_PREFIX}${envelopeBase64}${PDF_BACKUP_SUFFIX}\n`);
  const output = new Uint8Array(pdfBytes.length + marker.length);
  output.set(pdfBytes, 0);
  output.set(marker, pdfBytes.length);
  return bytesToBase64(output);
}

export type ExtractResult =
  | { ok: true; data: unknown; createdAt: string; format: number }
  | { ok: false; error: 'no-backup' | 'corrupt' | 'checksum' | 'invalid' };

/**
 * Извлекает резервный блок из base64 PDF.
 *
 * Порядок проверок: битый base64/нет блока → `corrupt`/`no-backup`;
 * битый JSON внутри блока → `corrupt`; чужие app/format → `invalid`;
 * несовпадение контрольной суммы → `checksum`. Любое исключение при разборе
 * конверта трактуется как `corrupt`.
 */
export function extractBackupFromPdf(pdfBase64: string): ExtractResult {
  let text: string;
  try {
    text = base64ToUtf8(pdfBase64);
  } catch {
    return { ok: false, error: 'corrupt' };
  }

  // Если бэкап дописывали несколько раз — берём последний блок.
  const markerStart = text.lastIndexOf(PDF_BACKUP_PREFIX);
  if (markerStart < 0) return { ok: false, error: 'no-backup' };

  const payloadStart = markerStart + PDF_BACKUP_PREFIX.length;
  const payloadEnd = text.indexOf(PDF_BACKUP_SUFFIX, payloadStart);
  if (payloadEnd < 0) return { ok: false, error: 'corrupt' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(base64ToUtf8(text.slice(payloadStart, payloadEnd)));
  } catch {
    return { ok: false, error: 'corrupt' };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'invalid' };
  }

  const envelope = parsed as Record<string, unknown>;
  if (envelope.app !== 'finance-tracker' || envelope.format !== 1) {
    return { ok: false, error: 'invalid' };
  }

  const dataJson = JSON.stringify(envelope.data);
  const expectedChecksum = typeof dataJson === 'string' ? fnv1a32(dataJson) : '';
  if (typeof envelope.checksum !== 'string' || envelope.checksum !== expectedChecksum) {
    return { ok: false, error: 'checksum' };
  }

  return {
    ok: true,
    data: envelope.data,
    createdAt: typeof envelope.createdAt === 'string' ? envelope.createdAt : '',
    format: 1,
  };
}
