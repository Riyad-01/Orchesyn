/**
 * Voice-note diary — IndexedDB layer.
 *
 * Audio blobs never belong in localStorage (U9 guards that budget); they live
 * in their own IDB database, same pattern as the U3 ledger. Privacy model:
 * recordings exist ONLY on this device, are excluded from U8 export (too
 * large) and can be deleted entry-by-entry.
 */

import type { DiaryMeta } from './diary-pure';

export interface DiaryEntry extends DiaryMeta {
  mimeType: string;
  size: number;
  blob: Blob;
}

const DB_NAME = 'osyn-diary';
const STORE = 'entries';

export function diaryAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveEntry(entry: DiaryEntry): Promise<boolean> {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    const put = tx.objectStore(STORE).put(entry); // one entry per id; re-record replaces
    put.onsuccess = () => resolve(true);
    put.onerror = (ev) => {
      ev.preventDefault();
      resolve(false);
    };
    tx.oncomplete = () => db.close();
    tx.onabort = () => {
      db.close();
      resolve(false);
    };
  });
}

/** Metadata only — blobs stay in the store until a single entry is played. */
export async function listMeta(): Promise<(DiaryMeta & { size: number; mimeType: string })[]> {
  const db = await openDb();
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => {
      const all = (req.result as DiaryEntry[]).map(({ blob: _blob, ...meta }) => meta);
      db.close();
      resolve(all.sort((a, b) => b.day.localeCompare(a.day)));
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}

export async function getEntry(id: string): Promise<DiaryEntry | null> {
  const db = await openDb();
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as DiaryEntry) ?? null);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function deleteEntry(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      resolve();
    };
  });
}

/** Ask the browser to protect the diary from storage eviction. Best effort. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    /* unsupported — fine */
  }
  return false;
}
