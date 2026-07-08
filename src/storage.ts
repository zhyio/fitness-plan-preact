import type { CachedData, HistoryRecord } from './types';

const DB_NAME = 'fitness-plan-cache';
const DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('workout_history')) {
        db.createObjectStore('workout_history', { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const idbCache = {
  async get(key: string): Promise<CachedData | undefined> {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readonly');
        const r = tx.objectStore('kv').get(key);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } catch {
      return undefined;
    }
  },

  async set(key: string, val: CachedData): Promise<void> {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (error) {
      console.warn('IDB set error:', error);
    }
  },

  async addHistory(record: HistoryRecord): Promise<void> {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('workout_history', 'readwrite');
        tx.objectStore('workout_history').add(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (error) {
      console.warn('IDB addHistory error:', error);
    }
  },

  async getAllHistory(): Promise<HistoryRecord[]> {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('workout_history', 'readonly');
        const r = tx.objectStore('workout_history').getAll();
        r.onsuccess = () => resolve((r.result || []) as HistoryRecord[]);
        r.onerror = () => reject(r.error);
      });
    } catch {
      return [];
    }
  }
};
