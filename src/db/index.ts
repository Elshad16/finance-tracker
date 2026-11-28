import type { Transaction } from '../types';
import { getMemoryRepository } from './memory';
import { sqliteRepository } from './sqlite';
import type { TxRepository } from './types';

export interface OpenResult {
  repo: TxRepository;
  transactions: Transaction[];
  backend: 'sqlite' | 'memory';
}

/**
 * Открывает SQLite; если нативный модуль недоступен (тесты, веб),
 * прозрачно переключается на хранилище в памяти.
 */
export async function openRepository(): Promise<OpenResult> {
  try {
    const transactions = await sqliteRepository.init();
    return { repo: sqliteRepository, transactions, backend: 'sqlite' };
  } catch (err) {
    console.warn('SQLite недоступен, данные будут храниться в памяти:', err);
    const repo = getMemoryRepository();
    const transactions = await repo.init();
    return { repo, transactions, backend: 'memory' };
  }
}

export type { TxRepository } from './types';
