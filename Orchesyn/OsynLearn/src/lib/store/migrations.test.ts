import { describe, it, expect } from 'vitest';
import { runMigrations, schemaVersion, SCHEMA_KEY, MIGRATIONS, type KV, type Migration } from './migrations';

function memKV(init: Record<string, string> = {}): KV & { dump(): Record<string, string> } {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

describe('migration registry (U2)', () => {
  it('fresh device: applies everything, lands on latest schema', () => {
    const s = memKV();
    const r = runMigrations(s);
    expect(r.from).toBe(0);
    expect(r.to).toBe(MIGRATIONS[MIGRATIONS.length - 1]?.id ?? 0);
    expect(r.failed).toBeUndefined();
  });

  it('is idempotent: a second boot applies nothing', () => {
    const s = memKV();
    runMigrations(s);
    const r2 = runMigrations(s);
    expect(r2.applied).toEqual([]);
  });

  it('migration #1 rewrites the legacy sarah coach to mira', () => {
    const s = memKV({ 'osyn:coach:character': 'sarah' });
    runMigrations(s);
    expect(s.getItem('osyn:coach:character')).toBe('mira');
  });

  it('leaves daniel untouched', () => {
    const s = memKV({ 'osyn:coach:character': 'daniel' });
    runMigrations(s);
    expect(s.getItem('osyn:coach:character')).toBe('daniel');
  });

  it('a throwing migration halts, keeps version at last success, retries later', () => {
    const boom: Migration[] = [
      { id: 1, description: 'ok', up: (s) => s.setItem('a', '1') },
      { id: 2, description: 'explodes once', up: () => { throw new Error('disk on fire'); } },
      { id: 3, description: 'after', up: (s) => s.setItem('b', '1') },
    ];
    const s = memKV();
    const r = runMigrations(s, boom);
    expect(r.applied).toEqual([1]);
    expect(r.failed?.id).toBe(2);
    expect(schemaVersion(s)).toBe(1);
    expect(s.getItem('b')).toBeNull(); // never skips ahead past a failure
    // "next boot" with the bug fixed:
    boom[1] = { id: 2, description: 'fixed', up: (s2) => s2.setItem('c', '1') };
    const r2 = runMigrations(s, boom);
    expect(r2.applied).toEqual([2, 3]);
    expect(schemaVersion(s)).toBe(3);
  });

  it('garbage schema value is treated as 0, not a crash', () => {
    const s = memKV({ [SCHEMA_KEY]: 'banana' });
    expect(schemaVersion(s)).toBe(0);
    expect(runMigrations(s).failed).toBeUndefined();
  });
});
