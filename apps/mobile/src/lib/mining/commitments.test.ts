import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  appendCommitment,
  COMMITMENTS_STORAGE_KEY,
  MAX_STORED_COMMITMENTS,
  readCommitments,
} from './commitments';

const store = vi.hoisted(() => new Map<string, string>());

vi.mock('../secure-item', () => ({
  secureGet: async (key: string): Promise<string | null> => store.get(key) ?? null,
  secureSet: async (key: string, value: string): Promise<void> => {
    store.set(key, value);
  },
}));

describe('commitments', () => {
  beforeEach(() => {
    store.clear();
  });

  it('appends and reads back commitments (happy path)', async () => {
    await appendCommitment({ blockHeight: 1, choice: 2, secret: 's1', commitmentHash: '0xh', at: 10 });
    await appendCommitment({ blockHeight: 2, choice: 0, secret: 's2', commitmentHash: null, at: 20 });
    const list = await readCommitments();
    expect(list).toHaveLength(2);
    expect(list[0]?.blockHeight).toBe(1);
    expect(list[1]?.commitmentHash).toBeNull();
  });

  it('caps the stored list at MAX_STORED_COMMITMENTS, dropping the oldest (edge case)', async () => {
    for (let index = 0; index < MAX_STORED_COMMITMENTS + 5; index += 1) {
      await appendCommitment({
        blockHeight: index,
        choice: 0,
        secret: 's',
        commitmentHash: null,
        at: index,
      });
    }
    const list = await readCommitments();
    expect(list).toHaveLength(MAX_STORED_COMMITMENTS);
    expect(list[0]?.blockHeight).toBe(5);
  });

  it('recovers from a corrupted stored value', async () => {
    store.set(COMMITMENTS_STORAGE_KEY, '{not json');
    expect(await readCommitments()).toEqual([]);
    await appendCommitment({ blockHeight: 3, choice: 1, secret: 's', commitmentHash: null, at: 1 });
    expect((await readCommitments())[0]?.blockHeight).toBe(3);
  });
});
