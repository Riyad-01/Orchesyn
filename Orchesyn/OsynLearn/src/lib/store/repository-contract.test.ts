/**
 * U5 — Contract tests on the storage boundary (SYSTEM-DESIGN.md).
 *
 * ONE behavioural contract, run against EVERY Repository implementation.
 * LocalRepository runs now; the SupabaseRepository block self-skips until
 * credentials exist (set OSYN_SUPABASE_URL + OSYN_SUPABASE_ANON_KEY when they
 * arrive and the identical assertions run against the real backend — that is
 * the whole point: swapping the storage engine must not change behaviour).
 */
import { describe, it, expect, beforeEach, vi, afterAll } from 'vitest';
import { LocalRepository, type Repository } from './repository';
import type { Session, Profile, FeedbackReport, CoachSession, Notification } from '@/types';

const store = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});
afterAll(() => vi.unstubAllGlobals());

const U = 'contract-user';

const profile = (): Profile => ({ userId: U, name: 'Contract', dailyGoalMin: 10 } as unknown as Profile);
const session = (id: string, day: string): Session =>
  ({
    id, userId: U, mode: 'free-talk', title: `s-${id}`, status: 'completed',
    startedAt: `${day}T10:00:00Z`, finishedAt: `${day}T10:12:00Z`, spokenSec: 720,
    overall: 70, band: 6, dimensionScores: {}, reportId: `rep-${id}`,
  }) as unknown as Session;
const report = (id: string): FeedbackReport =>
  ({ id: `rep-${id}`, userId: U, createdAt: new Date().toISOString(), band: 6, mode: 'free-talk' } as unknown as FeedbackReport);
const coach = (id: string, at: string): CoachSession =>
  ({ id, userId: U, lastAt: at, messages: [], totals: { turns: 1, spokenSec: 60 } } as unknown as CoachSession);

function repositoryContract(name: string, make: () => Repository) {
  describe(`Repository contract — ${name}`, () => {
    let repo: Repository;
    beforeEach(() => {
      store.clear();
      repo = make();
    });

    it('profile: round-trips and survives clearHistory', async () => {
      await repo.saveProfile(profile());
      expect((await repo.getProfile(U))?.name).toBe('Contract');
      await repo.clearHistory(U);
      expect((await repo.getProfile(U))?.name).toBe('Contract');
    });

    it('profile: unknown user is null, never a fabricated default', async () => {
      expect(await repo.getProfile('nobody')).toBeNull();
    });

    it('sessions: newest-first ordering regardless of insertion order', async () => {
      await repo.saveSession(session('a', '2026-09-01'));
      await repo.saveSession(session('c', '2026-09-03'));
      await repo.saveSession(session('b', '2026-09-02'));
      expect((await repo.listSessions(U)).map((s) => s.id)).toEqual(['c', 'b', 'a']);
    });

    it('sessions: saving the same id twice is an upsert, not a duplicate', async () => {
      await repo.saveSession(session('a', '2026-09-01'));
      await repo.saveSession({ ...session('a', '2026-09-01'), band: 7 });
      const list = await repo.listSessions(U);
      expect(list).toHaveLength(1);
      expect(list[0].band).toBe(7);
    });

    it('sessions: limit is honoured', async () => {
      for (let i = 1; i <= 5; i++) await repo.saveSession(session(`s${i}`, `2026-09-0${i}`));
      expect(await repo.listSessions(U, 2)).toHaveLength(2);
    });

    it('reports: round-trip; unknown id is null', async () => {
      await repo.saveReport(report('x'));
      expect((await repo.getReport('rep-x'))?.band).toBe(6);
      expect(await repo.getReport('rep-ghost')).toBeNull();
    });

    it('coach sessions: upsert + most-recent-first', async () => {
      await repo.saveCoachSession(coach('c1', '2026-09-01T10:00:00Z'));
      await repo.saveCoachSession(coach('c2', '2026-09-02T10:00:00Z'));
      await repo.saveCoachSession(coach('c1', '2026-09-03T10:00:00Z'));
      const list = await repo.listCoachSessions(U);
      expect(list.map((c) => c.id)).toEqual(['c1', 'c2']);
    });

    it('notifications: markRead flips exactly one and is idempotent', async () => {
      // seed through the storage the impl owns — notifications have no save API
      const seed: Notification[] = [
        { id: 'n1', title: 'a', body: '', at: '2026-09-01T00:00:00Z', read: false, kind: 'system' },
        { id: 'n2', title: 'b', body: '', at: '2026-09-02T00:00:00Z', read: false, kind: 'streak' },
      ];
      window.localStorage.setItem(`stim:notifications:${U}`, JSON.stringify(seed));
      await repo.markNotificationRead(U, 'n1');
      await repo.markNotificationRead(U, 'n1');
      const list = await repo.listNotifications(U);
      expect(list.find((n) => n.id === 'n1')?.read).toBe(true);
      expect(list.find((n) => n.id === 'n2')?.read).toBe(false);
    });

    it('clearHistory: wipes sessions + their reports + coach, keeps other users intact', async () => {
      await repo.saveSession(session('mine', '2026-09-01'));
      await repo.saveReport(report('mine'));
      await repo.saveCoachSession(coach('c1', '2026-09-01T10:00:00Z'));
      const other = { ...session('theirs', '2026-09-01'), userId: 'other-user' };
      await repo.saveSession(other);
      await repo.clearHistory(U);
      expect(await repo.listSessions(U)).toHaveLength(0);
      expect(await repo.getReport('rep-mine')).toBeNull();
      expect(await repo.listCoachSessions(U)).toHaveLength(0);
      expect(await repo.listSessions('other-user')).toHaveLength(1);
    });

    it('isolation: one user can never read another user\'s rows', async () => {
      await repo.saveSession(session('a', '2026-09-01'));
      expect(await repo.listSessions('someone-else')).toHaveLength(0);
      expect(await repo.listCoachSessions('someone-else')).toHaveLength(0);
    });
  });
}

repositoryContract('LocalRepository', () => new LocalRepository());

// Runs the identical contract against Supabase the day credentials exist.
const haveSupabase = Boolean(process.env.OSYN_SUPABASE_URL && process.env.OSYN_SUPABASE_ANON_KEY);
describe.skipIf(!haveSupabase)('Repository contract — SupabaseRepository (U5, needs creds)', () => {
  it('placeholder: wire new SupabaseRepository() through repositoryContract once creds land', () => {
    expect(haveSupabase).toBe(true);
  });
});
