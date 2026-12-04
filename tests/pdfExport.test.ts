import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { setLanguage } from '../src/i18n';
import { makeInitialData } from '../src/lib/defaults';
import {
  base64ToUtf8,
  embedBackupInPdf,
  extractBackupFromPdf,
  makeBackupEnvelope,
  utf8ToBase64,
  type BackupEnvelope,
} from '../src/lib/pdf';
import {
  buildReportModel,
  exportPdfReport,
  pdfPreview,
  pickPdfBackup,
} from '../src/lib/pdfExport';
import type { AppData } from '../src/types';

const mockPrint = Print.printToFileAsync as jest.Mock;
const mockRead = FileSystem.readAsStringAsync as jest.Mock;
const mockWrite = FileSystem.writeAsStringAsync as jest.Mock;
const mockPick = DocumentPicker.getDocumentAsync as jest.Mock;
const mockShareAvailable = Sharing.isAvailableAsync as jest.Mock;
const mockShare = Sharing.shareAsync as jest.Mock;

const FAKE_PDF = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n';
const FAKE_PDF_BASE64 = utf8ToBase64(FAKE_PDF);

function sampleData(): AppData {
  const data = makeInitialData();
  const expense = data.categories.find((category) => category.id === 'exp_food');
  const income = data.categories.find((category) => category.id === 'inc_salary');
  const categoryExpense = expense ?? data.categories.find((c) => c.type === 'expense');
  const categoryIncome = income ?? data.categories.find((c) => c.type === 'income');
  if (!categoryExpense || !categoryIncome) throw new Error('категории не найдены');

  const account = data.accounts[0];
  data.transactions.push(
    {
      id: 'tx-expense',
      type: 'expense',
      amount: 30000,
      currency: data.settings.baseCurrency,
      rate: 1,
      categoryId: categoryExpense.id,
      accountId: account?.id,
      date: '2026-01-10',
      note: 'Продукты на неделю',
      createdAt: 1,
    },
    {
      id: 'tx-income',
      type: 'income',
      amount: 100000,
      currency: data.settings.baseCurrency,
      rate: 1,
      categoryId: categoryIncome.id,
      accountId: account?.id,
      date: '2026-01-05',
      note: 'Зарплата',
      createdAt: 2,
    },
  );
  return data;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrint.mockResolvedValue({ uri: 'file:///cache/report.pdf' });
  mockRead.mockResolvedValue(FAKE_PDF_BASE64);
  mockWrite.mockResolvedValue(undefined);
  mockShareAvailable.mockResolvedValue(true);
  mockShare.mockResolvedValue(undefined);
  mockPick.mockResolvedValue({ canceled: true, assets: [] });
  setLanguage('ru');
});

describe('PDF-отчёт: модель и предпросмотр', () => {
  it('считает доходы, расходы, баланс и категории в базовой валюте', () => {
    const data = sampleData();
    const model = buildReportModel(data);

    expect(model.incomeText).toContain('100');
    expect(model.expenseText).toContain('30');
    expect(model.balanceText).toContain('70');
    expect(model.categories).toHaveLength(1);
    expect(model.categories[0].percentText).toBe('100%');
    expect(model.categories[0].name).toBe('Продукты');
    expect(model.transactions).toHaveLength(2);
    expect(model.transactions[0].date).toContain('2026');
    expect(model.transactions[0].negative).toBe(true);
    expect(model.accounts).toHaveLength(data.accounts.length);
  });

  it('pdfPreview показывает количество операций и период', () => {
    const preview = pdfPreview(sampleData());
    expect(preview.transactions).toBe(2);
    expect(preview.accounts).toBeGreaterThan(0);
    expect(preview.period).toContain('2026');
    expect(preview.period).toContain('—');
  });
});

describe('PDF-экспорт', () => {
  it('встраивает машиночитаемый бэкап в конец PDF и делится файлом', async () => {
    const data = sampleData();
    const uri = await exportPdfReport(data);

    expect(uri).toContain('finance-report-');
    expect(uri.endsWith('.pdf')).toBe(true);

    const writtenCall = mockWrite.mock.calls[0] as [string, string, { encoding: string }];
    expect(writtenCall[0]).toBe(uri);
    expect(writtenCall[2].encoding).toBe('base64');

    const extracted = extractBackupFromPdf(writtenCall[1]);
    expect(extracted.ok).toBe(true);
    if (extracted.ok) {
      expect((extracted.data as AppData).transactions).toHaveLength(2);
    }

    expect(mockShare).toHaveBeenCalledWith(
      uri,
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
  });
});

describe('PDF-импорт', () => {
  function pdfWith(data: AppData): string {
    return embedBackupInPdf(FAKE_PDF_BASE64, makeBackupEnvelope(data));
  }

  it('восстанавливает данные из PDF, созданного приложением', async () => {
    const data = sampleData();
    mockPick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///picked/report.pdf' }],
    });
    mockRead.mockResolvedValue(pdfWith(data));

    const result = await pickPdfBackup();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.transactions).toBe(2);
    expect(result.data.transactions).toHaveLength(2);
    expect(result.data.transactions.map((tx) => tx.id).sort()).toEqual([
      'tx-expense',
      'tx-income',
    ]);
  });

  it('отклоняет подменённые данные (checksum)', async () => {
    const data = sampleData();
    const envelopeBase64 = makeBackupEnvelope(data);
    const envelope = JSON.parse(base64ToUtf8(envelopeBase64)) as BackupEnvelope & {
      data: AppData;
    };
    envelope.data.transactions[0].amount = 1;
    const tampered = embedBackupInPdf(
      FAKE_PDF_BASE64,
      utf8ToBase64(JSON.stringify(envelope)),
    );

    mockPick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///picked/tampered.pdf' }],
    });
    mockRead.mockResolvedValue(tampered);

    const result = await pickPdfBackup();
    expect(result).toEqual({ ok: false, error: 'checksum' });
  });

  it('сообщает, что в обычном PDF нет данных приложения', async () => {
    mockPick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///picked/plain.pdf' }],
    });
    mockRead.mockResolvedValue(FAKE_PDF_BASE64);

    const result = await pickPdfBackup();
    expect(result).toEqual({ ok: false, error: 'no-backup' });
  });

  it('на повреждённом файле возвращает понятную ошибку', async () => {
    mockPick.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///picked/broken.pdf' }],
    });
    mockRead.mockResolvedValue('не-base64-вовсе');

    const result = await pickPdfBackup();
    expect(result).toEqual({ ok: false, error: 'corrupt' });
  });

  it('отмена выбора файла не считается ошибкой', async () => {
    mockPick.mockResolvedValue({ canceled: true, assets: [] });
    const result = await pickPdfBackup();
    expect(result).toEqual({ ok: false, error: 'cancelled' });
  });
});
