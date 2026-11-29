import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { t } from '../i18n';
import type { AppData } from '../types';

interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  data: AppData;
}

export async function exportBackup(data: AppData): Promise<void> {
  const stamp = new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, '-');
  const payload: BackupFile = {
    app: 'finance-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  const uri = `${FileSystem.cacheDirectory}finance-backup-${stamp}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'Сохранить резервную копию',
    });
  }
}

export async function pickBackupFile(): Promise<AppData> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) throw new Error('CANCELED');
  const asset = result.assets?.[0];
  if (!asset) throw new Error(t('backup.noFile'));

  const text = await FileSystem.readAsStringAsync(asset.uri);
  const parsed: unknown = JSON.parse(text);
  const candidate = (parsed as BackupFile)?.data ?? parsed;
  const data = candidate as AppData;

  if (
    !data ||
    typeof data !== 'object' ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.categories) ||
    !data.settings
  ) {
    throw new Error(t('backup.invalid'));
  }
  return data;
}
