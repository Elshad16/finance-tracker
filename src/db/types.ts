import type { Transaction } from '../types';

export interface TxRepository {
  /** Открывает хранилище и возвращает все операции. */
  init(): Promise<Transaction[]>;
  all(): Promise<Transaction[]>;
  insert(tx: Transaction): Promise<void>;
  update(tx: Transaction): Promise<void>;
  remove(id: string): Promise<void>;
  replaceAll(txs: Transaction[]): Promise<void>;
  /** Переносит операции из одной категории в другую (при удалении категории). */
  reassignCategory(fromId: string, toId: string): Promise<void>;
  getKv(key: string): Promise<string | null>;
  setKv(key: string, value: string): Promise<void>;
}

export function sortTx(a: Transaction, b: Transaction): number {
  if (a.date === b.date) return b.createdAt - a.createdAt;
  return a.date < b.date ? 1 : -1;
}
