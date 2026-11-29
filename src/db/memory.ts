import type { Transaction } from '../types';
import { sortTx, type TxRepository } from './types';

/**
 * Резервное хранилище в памяти. Используется, когда SQLite недоступен
 * (например, в юнит-тестах или на платформах без нативного модуля).
 */
export function createMemoryRepository(): TxRepository {
  let rows: Transaction[] = [];
  const kv = new Map<string, string>();

  return {
    async init() {
      return [...rows].sort(sortTx);
    },
    async all() {
      return [...rows].sort(sortTx);
    },
    async insert(tx) {
      rows = [tx, ...rows];
    },
    async update(tx) {
      rows = rows.map((row) => (row.id === tx.id ? tx : row));
    },
    async remove(id) {
      rows = rows.filter((row) => row.id !== id);
    },
    async replaceAll(txs) {
      rows = [...txs];
    },
    async reassignCategory(fromId, toId) {
      rows = rows.map((row) =>
        row.categoryId === fromId ? { ...row, categoryId: toId } : row,
      );
    },
    async getKv(key) {
      return kv.get(key) ?? null;
    },
    async setKv(key, value) {
      kv.set(key, value);
    },
  };
}

let singleton: TxRepository | null = null;

/** Один экземпляр на процесс — чтобы данные переживали перемонтирование. */
export function getMemoryRepository(): TxRepository {
  if (!singleton) singleton = createMemoryRepository();
  return singleton;
}

export function resetMemoryRepository(): void {
  singleton = null;
}
