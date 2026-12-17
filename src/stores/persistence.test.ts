import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEY, STORAGE_VERSION, useStorageStatus } from './persistence';
import { useHerOpsStore } from './useHerOpsStore';

const rehydrate = async (raw: string) => {
  useHerOpsStore.getState().reset();
  localStorage.setItem(STORAGE_KEY, raw);
  await useHerOpsStore.persist.rehydrate();
};

describe('persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    useStorageStatus.setState({ saveFailed: false, recovered: false, updated: false });
    useHerOpsStore.getState().reset();
  });

  it('restores saved progress', async () => {
    useHerOpsStore.getState().jumpTo('approved');
    const saved = localStorage.getItem(STORAGE_KEY)!;
    await rehydrate(saved);
    expect(useHerOpsStore.getState().data.jobs.find((job) => job.id === 'job-2041')?.stage).toBe('approved');
    expect(useStorageStatus.getState().recovered).toBe(false);
  });

  it.each([
    ['malformed JSON', '{not json'],
    ['another version', JSON.stringify({ version: 99, state: {} })],
    [
      'the current version with the wrong shape',
      JSON.stringify({ version: STORAGE_VERSION, state: { role: 'owner' } }),
    ],
  ])('recovers to seed data from %s', async (_name, raw) => {
    await rehydrate(raw);
    expect(useHerOpsStore.getState().data.jobs.length).toBeGreaterThan(5);
    expect(useStorageStatus.getState().recovered).toBe(true);
  });

  it('says so when saved data comes from an older version of the demo', async () => {
    await rehydrate(
      JSON.stringify({ version: STORAGE_VERSION - 1, state: { role: 'owner', employeeId: 'x', data: {} } }),
    );
    expect(useHerOpsStore.getState().data.jobs.length).toBeGreaterThan(5);
    expect(useStorageStatus.getState().updated).toBe(true);
    expect(useStorageStatus.getState().recovered).toBe(false);
  });

  it('reports a failed save instead of claiming success', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    useHerOpsStore.getState().simulateRequest();
    expect(useStorageStatus.getState().saveFailed).toBe(true);
    spy.mockRestore();
  });

  it('blocks a command the active role may not run', () => {
    useHerOpsStore.getState().setRole('accounting');
    expect(useHerOpsStore.getState().run({ type: 'analyze', jobId: 'job-2042' })).toMatch(/Owner/);
  });
});
