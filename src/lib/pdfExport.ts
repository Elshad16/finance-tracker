import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { t } from '../i18n';
import { categoryName } from '../i18n/labels';
import { accountBalance, convertCurrency, ratesFromCurrencies } from './accounts';
import { formatDateLong } from './date';
import { formatMoney, formatNumber } from './money';
import {
  buildReportHtml,
  embedBackupInPdf,
  extractBackupFromPdf,
  makeBackupEnvelope,
  type ReportLabels,
  type ReportModel,
} from './pdf';
import { baseAmount, baseCurrencyOf, categoryOf } from './selectors';
import { sanitizeAppData } from '../store/sanitize';
import type { AppData } from '../types';

export interface PdfPreview {
  transactions: number;
  categories: number;
  accounts: number;
  period: string | null;
}

export type PdfImportResult =
  | {
      ok: true;
      data: AppData;
      skipped: number;
      reassigned: number;
      preview: PdfPreview;
    }
  | { ok: false; error: 'cancelled' | 'no-backup' | 'corrupt' | 'checksum' | 'invalid' };

function periodLabel(data: AppData): string | null {
  const dates = data.transactions.map((tx) => tx.date).sort();
  if (dates.length === 0) return null;
  const start = formatDateLong(dates[0]);
  const end = formatDateLong(dates[dates.length - 1]);
  return start === end ? start : `${start} — ${end}`;
}

export function pdfPreview(data: AppData): PdfPreview {
  return {
    transactions: data.transactions.length,
    categories: data.categories.length,
    accounts: data.accounts.length,
    period: periodLabel(data),
  };
}

/** Собирает модель отчёта из текущих данных (в базовой валюте). */
export function buildReportModel(data: AppData): ReportModel {
  const base = baseCurrencyOf(data.settings);
  const rates = ratesFromCurrencies(data.settings.currencies);

  let income = 0;
  let expense = 0;
  const byCategory = new Map<string, number>();
  for (const tx of data.transactions) {
    const amount = baseAmount(tx);
    if (tx.type === 'income') {
      income += amount;
    } else {
      expense += amount;
      byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + amount);
    }
  }

  const categoryRows = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([categoryId, total]) => {
      const category = categoryOf(data.categories, categoryId);
      return {
        name: categoryName(category),
        totalText: formatMoney(total, base),
        percentText:
          expense > 0 ? `${formatNumber((total / expense) * 100, 0)}%` : '0%',
        color: category?.color ?? '#94A3B8',
      };
    });

  const transactions = [...data.transactions]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((tx) => ({
      date: formatDateLong(tx.date),
      category: categoryName(categoryOf(data.categories, tx.categoryId)),
      note: tx.note,
      amountText: `${tx.type === 'expense' ? '−' : '+'}${formatMoney(
        baseAmount(tx),
        base,
      )}`,
      negative: tx.type === 'expense',
    }));

  const accounts = data.accounts
    .filter((account) => !account.archived)
    .map((account) => {
      const balance = convertCurrency(
        accountBalance(account, data.transactions, data.transfers, rates, data.goals),
        account.currency,
        base.code,
        rates,
      );
      return { name: account.name, balanceText: formatMoney(balance, base) };
    });

  const period = periodLabel(data);
  const periodStart = period ? period.split(' — ')[0] : null;
  const periodEnd = period ? (period.split(' — ')[1] ?? periodStart) : null;

  return {
    periodStart,
    periodEnd,
    incomeText: formatMoney(income, base),
    expenseText: formatMoney(expense, base),
    balanceText: formatMoney(income - expense, base),
    baseSymbol: base.symbol,
    categories: categoryRows,
    transactions,
    accounts,
  };
}

export function buildReportLabels(): ReportLabels {
  return {
    title: t('pdf.title'),
    period: t('pdf.period'),
    income: t('pdf.income'),
    expense: t('pdf.expense'),
    balance: t('pdf.balance'),
    byCategories: t('pdf.byCategories'),
    operations: t('pdf.operations'),
    accounts: t('pdf.accounts'),
    note: t('pdf.note'),
    noNote: t('pdf.noNote'),
    empty: t('pdf.empty'),
    date: t('pdf.date'),
    category: t('pdf.category'),
    amount: t('pdf.amount'),
  };
}

/**
 * Экспорт PDF: печатает HTML в PDF, встраивает в конец файла машиночитаемый
 * бэкап (base64 JSON + checksum) и открывает системное «Поделиться».
 * Возвращает путь к готовому PDF в кэше.
 */
export async function exportPdfReport(data: AppData): Promise<string> {
  const html = buildReportHtml(buildReportModel(data), buildReportLabels());
  const printed = await Print.printToFileAsync({ html });

  let base64 = (printed as { base64?: string }).base64;
  if (!base64) {
    base64 = await FileSystem.readAsStringAsync(printed.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  const embedded = embedBackupInPdf(base64, makeBackupEnvelope(data));
  const stamp = new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, '-');
  const uri = `${FileSystem.cacheDirectory}finance-report-${stamp}.pdf`;
  await FileSystem.writeAsStringAsync(uri, embedded, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: t('pdf.shareTitle'),
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

/**
 * Импорт только из PDF, созданного приложением: достаём встроенный бэкап,
 * проверяем checksum и полностью валидируем данные до любых изменений в базе.
 */
export async function pickPdfBackup(): Promise<PdfImportResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return { ok: false, error: 'cancelled' };

  const asset = result.assets?.[0];
  if (!asset) return { ok: false, error: 'corrupt' };

  let base64: string;
  try {
    base64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch {
    return { ok: false, error: 'corrupt' };
  }

  const extracted = extractBackupFromPdf(base64);
  if (!extracted.ok) {
    if (extracted.error === 'no-backup') return { ok: false, error: 'no-backup' };
    if (extracted.error === 'checksum') return { ok: false, error: 'checksum' };
    if (extracted.error === 'invalid') return { ok: false, error: 'invalid' };
    return { ok: false, error: 'corrupt' };
  }

  try {
    const cleaned = sanitizeAppData(extracted.data);
    return {
      ok: true,
      data: cleaned.data,
      skipped: cleaned.skipped,
      reassigned: cleaned.reassigned,
      preview: pdfPreview(cleaned.data),
    };
  } catch {
    return { ok: false, error: 'invalid' };
  }
}
