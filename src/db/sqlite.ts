import * as SQLite from 'expo-sqlite';

import type { Transaction } from '../types';
import { sortTx, type TxRepository } from './types';

const DB_NAME = 'finance.db';

interface TxRow {
  id: string;
  type: string;
  amount: number;
  currency: string;
  rate: number;
  category_id: string;
  account_id: string | null;
  date: string;
  note: string;
  created_at: number;
}

const SCHEMA_VERSION = 1;

let database: SQLite.SQLiteDatabase | null = null;

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (database) return database;
  const opened = await SQLite.openDatabaseAsync(DB_NAME);
  await opened.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      rate REAL NOT NULL,
      category_id TEXT NOT NULL,
      account_id TEXT NOT NULL DEFAULT 'main',
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  // Миграция: в старых базах колонки account_id не было.
  const row = await opened.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version < SCHEMA_VERSION) {
    try {
      await opened.execAsync(
        "ALTER TABLE transactions ADD COLUMN account_id TEXT NOT NULL DEFAULT 'main'",
      );
    } catch {
      // Колонка уже есть — это нормально.
    }
    await opened.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }

  database = opened;
  return opened;
}

function toTx(row: TxRow): Transaction {
  return {
    id: row.id,
    type: row.type === 'income' ? 'income' : 'expense',
    amount: row.amount,
    currency: row.currency,
    rate: row.rate,
    categoryId: row.category_id,
    accountId: row.account_id ?? 'main',
    date: row.date,
    note: row.note ?? '',
    createdAt: row.created_at,
  };
}

export const sqliteRepository: TxRepository = {
  async init() {
    const opened = await db();
    const rows = await opened.getAllAsync<TxRow>('SELECT * FROM transactions');
    return rows.map(toTx).sort(sortTx);
  },

  async all() {
    const opened = await db();
    const rows = await opened.getAllAsync<TxRow>('SELECT * FROM transactions');
    return rows.map(toTx).sort(sortTx);
  },

  async insert(tx) {
    const opened = await db();
    await opened.runAsync(
      `INSERT OR REPLACE INTO transactions
         (id, type, amount, currency, rate, category_id, account_id, date, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      tx.id,
      tx.type,
      tx.amount,
      tx.currency,
      tx.rate,
      tx.categoryId,
      tx.accountId ?? 'main',
      tx.date,
      tx.note,
      tx.createdAt,
    );
  },

  async update(tx) {
    const opened = await db();
    await opened.runAsync(
      `UPDATE transactions
          SET type = ?, amount = ?, currency = ?, rate = ?, category_id = ?, account_id = ?, date = ?, note = ?
        WHERE id = ?`,
      tx.type,
      tx.amount,
      tx.currency,
      tx.rate,
      tx.categoryId,
      tx.accountId ?? 'main',
      tx.date,
      tx.note,
      tx.id,
    );
  },

  async remove(id) {
    const opened = await db();
    await opened.runAsync('DELETE FROM transactions WHERE id = ?', id);
  },

  async replaceAll(txs) {
    const opened = await db();
    // Всё или ничего: при сбое посреди импорта старая база останется целой.
    await opened.withTransactionAsync(async () => {
      await opened.execAsync('DELETE FROM transactions');
      for (const tx of txs) {
        await opened.runAsync(
          `INSERT OR REPLACE INTO transactions
             (id, type, amount, currency, rate, category_id, account_id, date, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          tx.id,
          tx.type,
          tx.amount,
          tx.currency,
          tx.rate,
          tx.categoryId,
          tx.accountId ?? 'main',
          tx.date,
          tx.note,
          tx.createdAt,
        );
      }
    });
  },

  async reassignCategory(fromId, toId) {
    const opened = await db();
    await opened.runAsync(
      'UPDATE transactions SET category_id = ? WHERE category_id = ?',
      toId,
      fromId,
    );
  },

  async getKv(key) {
    const opened = await db();
    const row = await opened.getFirstAsync<{ value: string }>(
      'SELECT value FROM kv WHERE key = ?',
      key,
    );
    return row?.value ?? null;
  },

  async setKv(key, value) {
    const opened = await db();
    await opened.runAsync(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
  },
};
