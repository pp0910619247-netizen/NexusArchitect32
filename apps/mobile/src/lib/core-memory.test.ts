import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Core Memory identity anchors (AGENTS.md §5): the owner name and the AI name
 * live in the Core tier, which never expires. `core-memory.ts` had no test at
 * all, so the id strings, the trimming and the "empty when unset" contract
 * were unguarded — a silent id change would orphan every existing install's
 * identity records.
 */

const mocks = vi.hoisted(() => ({
  upsertCoreMemory: vi.fn(async (_id: string, _content: string): Promise<void> => undefined),
  getMemoryById: vi.fn(async (_id: string): Promise<{ id: string; content: string } | null> => null),
}));

vi.mock('./db', () => mocks);

const { AI_NAME_MEMORY_ID, OWNER_NAME_MEMORY_ID, loadIdentityNames, saveIdentityNames } =
  await import('./core-memory');

beforeEach(() => {
  mocks.upsertCoreMemory.mockReset();
  mocks.upsertCoreMemory.mockImplementation(async () => undefined);
  mocks.getMemoryById.mockReset();
  mocks.getMemoryById.mockImplementation(async () => null);
});

describe('core memory identity ids', () => {
  it('keeps the documented, stable record ids', () => {
    expect(OWNER_NAME_MEMORY_ID).toBe('core:owner_name');
    expect(AI_NAME_MEMORY_ID).toBe('core:ai_name');
  });
});

describe('saveIdentityNames', () => {
  it('writes both names into Core Memory under their own ids', async () => {
    await saveIdentityNames('Ann', 'NEX');

    expect(mocks.upsertCoreMemory).toHaveBeenCalledTimes(2);
    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(OWNER_NAME_MEMORY_ID, 'Ann');
    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(AI_NAME_MEMORY_ID, 'NEX');
  });

  it('trims surrounding whitespace before persisting', async () => {
    await saveIdentityNames('  Ann  ', '\n NEX \t');

    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(OWNER_NAME_MEMORY_ID, 'Ann');
    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(AI_NAME_MEMORY_ID, 'NEX');
  });

  it('still stores an intentionally cleared name as an empty string', async () => {
    await saveIdentityNames('   ', '');

    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(OWNER_NAME_MEMORY_ID, '');
    expect(mocks.upsertCoreMemory).toHaveBeenCalledWith(AI_NAME_MEMORY_ID, '');
  });

  it('propagates a storage failure instead of reporting success', async () => {
    mocks.upsertCoreMemory.mockRejectedValueOnce(new Error('SQLITE_FULL'));

    await expect(saveIdentityNames('Ann', 'NEX')).rejects.toThrow('SQLITE_FULL');
  });
});

describe('loadIdentityNames', () => {
  it('returns the stored content for both records', async () => {
    mocks.getMemoryById.mockImplementation(async (id: string) =>
      id === OWNER_NAME_MEMORY_ID ? { id, content: 'Ann' } : { id, content: 'NEX' },
    );

    await expect(loadIdentityNames()).resolves.toEqual({ ownerName: 'Ann', aiName: 'NEX' });
  });

  it('returns empty strings when nothing has been saved yet', async () => {
    await expect(loadIdentityNames()).resolves.toEqual({ ownerName: '', aiName: '' });
  });

  it('treats a missing record as empty rather than failing', async () => {
    mocks.getMemoryById.mockImplementation(async (id: string) =>
      id === OWNER_NAME_MEMORY_ID ? { id, content: 'Ann' } : null,
    );

    await expect(loadIdentityNames()).resolves.toEqual({ ownerName: 'Ann', aiName: '' });
  });

  it('reads each id exactly once', async () => {
    await loadIdentityNames();

    expect(mocks.getMemoryById).toHaveBeenCalledTimes(2);
    expect(mocks.getMemoryById).toHaveBeenCalledWith(OWNER_NAME_MEMORY_ID);
    expect(mocks.getMemoryById).toHaveBeenCalledWith(AI_NAME_MEMORY_ID);
  });
});
