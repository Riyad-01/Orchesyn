/**
 * U3 — Append-only practice ledger (SYSTEM-DESIGN.md).
 *
 * Every completed practice is an immutable event; everything else (streaks,
 * band history, teacher digest) is a FOLD over the log — see folds.ts.
 * Why: sync = replay through the existing SyncQueue (append-only tables are
 * trivial under RLS); multi-device has no merge conflicts by construction.
 *
 * Storage: IndexedDB in the browser (localStorage fallback for private mode),
 * injected in-memory store for tests. SHADOW MODE first: we dual-write next
 * to the existing repository without changing any reads, behind a flag.
 */

export interface LedgerEvent {
  /** idempotency key — same event appended twice stores once */
  id: string;
  type: 'session.completed' | 'coach.completed' | 'mock.completed' | 'ai.usage';
  at: string; // ISO
  v: 1;
  payload: Record<string, unknown>;
}

export interface LedgerStore {
  append(e: LedgerEvent): Promise<boolean>; // false = duplicate id (ignored)
  list(): Promise<LedgerEvent[]>;           // ascending by insertion
  count(): Promise<number>;
}

/* ------------------------------- test store ------------------------------- */

export class MemoryLedger implements LedgerStore {
  private events: LedgerEvent[] = [];
  async append(e: LedgerEvent): Promise<boolean> {
    if (this.events.some((x) => x.id === e.id)) return false;
    this.events.push(Object.freeze({ ...e }));
    return true;
  }
  async list(): Promise<LedgerEvent[]> { return [...this.events]; }
  async count(): Promise<number> { return this.events.length; }
}

/* ----------------------------- browser store ------------------------------ */

const DB_NAME = 'osyn-ledger';
const STORE = 'events';
const LS_FALLBACK = 'osyn:ledger:fallback';
const LS_CAP = 500; // localStorage fallback is a lifeboat, not the ship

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

export class IdbLedger implements LedgerStore {
  async append(e: LedgerEvent): Promise<boolean> {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const add = tx.objectStore(STORE).add(e); // add() rejects duplicates — idempotency for free
      add.onsuccess = () => resolve(true);
      add.onerror = (ev) => { ev.preventDefault(); resolve(false); };
      tx.oncomplete = () => db.close();
      tx.onabort = () => { db.close(); resolve(false); };
    });
  }
  async list(): Promise<LedgerEvent[]> {
    const db = await openDb();
    return new Promise((resolve) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = () => { db.close(); resolve((req.result as LedgerEvent[]).sort((a, b) => a.at.localeCompare(b.at))); };
      req.onerror = () => { db.close(); resolve([]); };
    });
  }
  async count(): Promise<number> {
    const db = await openDb();
    return new Promise((resolve) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).count();
      req.onsuccess = () => { db.close(); resolve(req.result); };
      req.onerror = () => { db.close(); resolve(0); };
    });
  }
}

export class LocalStorageLedger implements LedgerStore {
  private read(): LedgerEvent[] {
    try { return JSON.parse(window.localStorage.getItem(LS_FALLBACK) ?? '[]') as LedgerEvent[]; } catch { return []; }
  }
  async append(e: LedgerEvent): Promise<boolean> {
    const list = this.read();
    if (list.some((x) => x.id === e.id)) return false;
    try { window.localStorage.setItem(LS_FALLBACK, JSON.stringify([...list, e].slice(-LS_CAP))); return true; } catch { return false; }
  }
  async list(): Promise<LedgerEvent[]> { return this.read().sort((a, b) => a.at.localeCompare(b.at)); }
  async count(): Promise<number> { return this.read().length; }
}

/* -------------------------------- singleton ------------------------------- */

export const LEDGER_FLAG = 'osyn:flag:ledger'; // '0' disables shadow writes

export function ledgerEnabled(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(LEDGER_FLAG) !== '0'; } catch { return false; }
}

let instance: LedgerStore | null = null;
export function practiceLedger(): LedgerStore | null {
  if (typeof window === 'undefined') return null;
  if (!instance) {
    try { instance = typeof indexedDB !== 'undefined' ? new IdbLedger() : new LocalStorageLedger(); }
    catch { try { instance = new LocalStorageLedger(); } catch { return null; } }
  }
  return instance;
}

/** Fire-and-forget shadow write — ledger failures must never break a save. */
export function shadowAppend(type: LedgerEvent['type'], id: string, payload: Record<string, unknown>, at = new Date().toISOString()): void {
  if (!ledgerEnabled()) return;
  const store = practiceLedger();
  if (!store) return;
  void store.append({ id: `${type}:${id}`, type, at, v: 1, payload }).catch(() => undefined);
}
