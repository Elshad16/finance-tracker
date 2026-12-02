import { t } from '../i18n';
import type { CurrencyDef, RatesSource } from '../types';
import { todayISO, toISODate } from './date';

export interface RatesSnapshot {
  base: string;
  /** Сколько единиц валюты стоит 1 единица базовой. */
  rates: Record<string, number>;
  updatedAt: string;
}

/** Курсы к базовой валюте из автоматического источника. */
export interface AutoRates {
  source: RatesSource;
  /** Дата курса в формате YYYY-MM-DD. */
  date: string;
  /** Сколько единиц базовой валюты стоит 1 единица этой валюты. */
  rates: Record<string, number>;
}

/** Источник и дата курса — метаданные для Settings. */
export type AutoRatesMeta = Omit<AutoRates, 'rates'>;

/** Результат разбора XML официального курса Нацбанка РК. */
export interface NbkRates {
  /** Дата курса в формате YYYY-MM-DD (из pubDate элемента). */
  date?: string;
  /** Сколько тенге стоит 1 единица валюты; KZT = 1. */
  rates: Record<string, number>;
}

export interface ApplyAutoRatesResult {
  currencies: CurrencyDef[];
  /** Сколько валют с ручным курсом не тронуто. */
  manualKept: number;
  /** Метаданные применённого источника — их удобно записать в Settings. */
  meta: AutoRatesMeta;
}

const ENDPOINT = 'https://open.er-api.com/v6/latest';
/** Официальные курсы Нацбанка РК: последние и на дату. */
const NBK_ENDPOINT = 'https://nationalbank.kz/rss/rates_all.xml';
const NBK_DATE_ENDPOINT = 'https://nationalbank.kz/rss/get_rates.cfm';
/** Курсы считаем свежими 6 часов. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** Таймаут запроса курсов НБ РК, чтобы не ждать вечно. */
const FETCH_TIMEOUT_MS = 10_000;

export function isRatesStale(updatedAt: string | undefined): boolean {
  if (!updatedAt) return true;
  const time = Date.parse(updatedAt);
  if (Number.isNaN(time)) return true;
  return Date.now() - time > MAX_AGE_MS;
}

export async function fetchRates(base: string): Promise<RatesSnapshot> {
  const response = await fetch(`${ENDPOINT}/${encodeURIComponent(base)}`);
  if (!response.ok) throw new Error(`Сервис курсов ответил ${response.status}`);

  const json = (await response.json()) as {
    result?: string;
    rates?: Record<string, number>;
  };
  if (!json.rates || typeof json.rates !== 'object') {
    throw new Error('Сервис курсов вернул пустой ответ');
  }

  return {
    base,
    rates: json.rates,
    updatedAt: new Date().toISOString(),
  };
}

/** Снимает BOM, раскрывает CDATA и простые XML-сущности в тексте тега. */
function decodeXmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Текст первого тега (без учёта регистра и пробелов вокруг). */
function tagText(xml: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, 'i');
  const match = re.exec(xml);
  return match ? decodeXmlEntities(match[1]).trim() : undefined;
}

function normalizeCode(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const code = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : undefined;
}

/** Положительное число из description: точка или запятая, пробелы допускаются. */
function parseDecimal(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const normalized = raw.replace(/[\s\u00A0]+/g, '').replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function parseQuant(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') return 1;
  const normalized = raw.replace(/[\s\u00A0]+/g, '');
  if (!/^\d+$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

const DATE_DMY = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Приводит дату НБ РК (ДД.ММ.ГГГГ) или RFC-дату к ISO YYYY-MM-DD. */
function normalizeRateDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim();
  const dmy = DATE_DMY.exec(text);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (DATE_ISO.test(text)) return text;
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return undefined;
  return toISODate(new Date(parsed));
}

/**
 * Разбирает XML Нацбанка РК (rates_all.xml / get_rates.cfm) без сторонних
 * библиотек. Возвращает курсы «тенге за 1 единицу валюты»; для KZT — 1.
 * Пустой ответ или мусор дают пустой объект rates.
 */
export function parseNbkRates(xml: string): NbkRates {
  const source =
    typeof xml === 'string' ? xml.replace(/^\uFEFF/, '').trim() : '';
  const rates: Record<string, number> = {};
  let date: string | undefined;

  const items = source.match(/<item\b[^>]*>[\s\S]*?<\/item\s*>/gi) ?? [];
  for (const item of items) {
    const code = normalizeCode(tagText(item, 'title'));
    if (!code) continue;
    const perQuant = parseDecimal(tagText(item, 'description'));
    const quant = parseQuant(tagText(item, 'quant'));
    if (perQuant === undefined || quant === undefined) continue;
    if (rates[code] === undefined) rates[code] = perQuant / quant;
    if (!date) date = normalizeRateDate(tagText(item, 'pubDate'));
  }

  if (!date) date = normalizeRateDate(tagText(source, 'pubDate'));

  // Тенге — базовая валюта самого НБ РК, в XML его нет.
  if (Object.keys(rates).length > 0) rates.KZT = 1;

  return date ? { date, rates } : { rates };
}

/**
 * Пересчитывает курсы НБ РК (тенге за единицу) в кросс-курсы к базовой
 * валюте пользователя: rate(code) = nbk[code] / nbk[base]. Базовая = 1,
 * отсутствующие в ответе валюты не появляются.
 */
export function crossRates(
  nbk: Record<string, number>,
  baseCode: string,
): Record<string, number> {
  const base = baseCode.trim().toUpperCase();
  const baseRate = nbk[base];
  if (typeof baseRate !== 'number' || !Number.isFinite(baseRate) || baseRate <= 0) {
    return {};
  }

  const result: Record<string, number> = {};
  for (const [rawCode, value] of Object.entries(nbk)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    const code = rawCode.trim().toUpperCase();
    result[code] = code === base ? 1 : value / baseRate;
  }
  return result;
}

/** Снимок open.er-api.com (единиц валюты за 1 базовую) → курсы к базовой. */
export function snapshotToAutoRates(snapshot: RatesSnapshot): AutoRates {
  const base = snapshot.base.trim().toUpperCase();
  const rates: Record<string, number> = {};
  for (const [rawCode, perBase] of Object.entries(snapshot.rates)) {
    if (typeof perBase !== 'number' || !Number.isFinite(perBase) || perBase <= 0) continue;
    rates[rawCode.trim().toUpperCase()] = 1 / perBase;
  }
  rates[base] = 1;
  return {
    source: 'er-api',
    date: snapshot.updatedAt.slice(0, 10),
    rates,
  };
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** ДД.ММ.ГГГГ для параметра fdate; нераспознанную строку отдаём как есть. */
function toNbkDate(value: string): string {
  const iso = normalizeRateDate(value);
  if (!iso) return value.trim();
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}

/**
 * Основной источник — официальные курсы НБ РК (XML). При ошибке сети,
 * пустом или невалидном ответе (или валюте, которой нет в НБ РК) —
 * резервный open.er-api.com через старый fetchRates.
 */
export async function fetchNbkRates(
  baseCode: string,
  date?: string,
): Promise<AutoRates> {
  const base = baseCode.trim().toUpperCase();

  try {
    const url = date
      ? `${NBK_DATE_ENDPOINT}?fdate=${encodeURIComponent(toNbkDate(date))}`
      : NBK_ENDPOINT;
    const response = await fetchWithTimeout(url);
    if (response.ok) {
      const parsed = parseNbkRates(await response.text());
      const rates = crossRates(parsed.rates, base);
      if (Object.keys(rates).length > 0) {
        return {
          source: 'nbk',
          date: parsed.date ?? (date ? toNbkDateISO(date) : todayISO()),
          rates,
        };
      }
    }
  } catch {
    // Ниже уходим на резервный источник.
  }

  return snapshotToAutoRates(await fetchRates(base));
}

function toNbkDateISO(value: string): string {
  return normalizeRateDate(value) ?? todayISO();
}

/**
 * Применяет авто-курсы к справочнику валют, не трогая валюты с ручным
 * курсом (manualRate: true). Базовая валюта всегда получает курс 1.
 */
export function applyAutoRates(
  currencies: CurrencyDef[],
  autoRates: Record<string, number>,
  baseCode: string,
  meta: AutoRatesMeta,
): ApplyAutoRatesResult {
  const base = baseCode.trim().toUpperCase();
  const normalized = new Map<string, number>();
  for (const [rawCode, value] of Object.entries(autoRates)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    normalized.set(rawCode.trim().toUpperCase(), value);
  }

  let manualKept = 0;
  const next = currencies.map((currency) => {
    const code = currency.code.trim().toUpperCase();
    if (code === base) {
      return { ...currency, rate: 1, manualRate: undefined };
    }
    if (currency.manualRate) {
      manualKept += 1;
      return currency;
    }
    const rate = normalized.get(code);
    if (rate === undefined) return currency;
    return { ...currency, rate, manualRate: undefined };
  });

  return { currencies: next, manualKept, meta };
}

/** Пересчитывает курсы справочника по снимку из интернета. */
export function mergeRates(
  currencies: CurrencyDef[],
  snapshot: RatesSnapshot,
): CurrencyDef[] {
  const auto = snapshotToAutoRates(snapshot);
  return applyAutoRates(currencies, auto.rates, snapshot.base, auto).currencies;
}

export function formatRatesUpdatedAt(value: string | undefined): string {
  if (!value) return t('rates.never');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('rates.never');
  const pad = (n: number) => String(n).padStart(2, '0');
  return t('rates.format', {
    date: `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  });
}
