import { t, tList } from '../i18n';

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Локальная дата из ISO-строки YYYY-MM-DD (без сдвигов часового пояса). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function monthKeyOfDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

export function currentMonthKey(): string {
  return monthKeyOfDate(new Date());
}

export function addMonthsKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKeyOfDate(d);
}

export function monthTitle(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const name = tList('date.months')[m - 1] ?? '';
  return `${name} ${y}`;
}

export function monthShortTitle(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const name = tList('date.months')[m - 1] ?? '';
  return `${name.slice(0, 3).toLowerCase()} ${String(y).slice(2)}`;
}

export function monthYear(key: string): { month: number; year: number } {
  const [y, m] = key.split('-').map(Number);
  return { month: m - 1, year: y };
}

export function daysInMonth(key: string): number {
  const { month, year } = monthYear(key);
  return new Date(year, month + 1, 0).getDate();
}

/** Первый день месяца, номер дня недели по понедельнику = 0. */
export function firstWeekdayOffset(key: string): number {
  const { month, year } = monthYear(key);
  const jsDay = new Date(year, month, 1).getDay();
  return (jsDay + 6) % 7;
}

export function formatDateLong(iso: string): string {
  const d = parseISODate(iso);
  return t('date.fullDate', {
    day: d.getDate(),
    month: tList('date.monthsGenitive')[d.getMonth()],
    year: d.getFullYear(),
  });
}

export function formatDateShort(iso: string): string {
  const d = parseISODate(iso);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function formatDayHeader(iso: string): string {
  if (iso === todayISO()) return t('date.today');
  const yesterday = toISODate(new Date(Date.now() - 86400000));
  if (iso === yesterday) return t('date.yesterday');
  const d = parseISODate(iso);
  return t('date.dayHeader', {
    day: d.getDate(),
    month: tList('date.monthsGenitive')[d.getMonth()],
    weekday: tList('date.weekdaysShort')[d.getDay()],
  });
}

export function weekdayMinis(): string[] {
  return tList('date.weekdaysMini');
}

export function lastMonthKeys(anchor: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(addMonthsKey(anchor, -i));
  return out;
}

export function isFutureDate(iso: string): boolean {
  return iso > todayISO();
}
