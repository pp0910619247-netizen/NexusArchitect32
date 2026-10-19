// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  EMPTY_EVENT_SNAPSHOT,
  signSnapshot,
  verifySnapshot,
  type FileEventSnapshot,
} from '../src/index.js';

/**
 * Ed25519 signed Explorer snapshots. The export step signs
 * (SNAPSHOT_SIGNING_KEY) and the explorer verifies with the matching public
 * key (NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY); a tampered payload must never pass.
 */

const ENV_KEYS = ['SNAPSHOT_SIGNING_KEY', 'NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY'] as const;
const SIGNING_KEY = '11'.repeat(32); // 32 bytes, valid hex
const OTHER_PUBLIC_KEY = '22'.repeat(32); // valid shape but not the signer's key
const ORIGINAL_ENV = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));

const QUIZ_BLOCK = {
  height: 42,
  blockHash: `0x${'b'.repeat(64)}`,
  parentHash: `0x${'0'.repeat(64)}`,
  timestamp: 1_700_000_000_000,
  difficultyBits: 12,
  isHard: false,
  isMilestone: false,
  attempts: 10,
  miner: 'miner-a',
  questionId: 'q-42',
  disciplineId: 'math',
  disciplineTh: 'คณิตศาสตร์',
  disciplineEn: 'Mathematics',
  promptTh: 'ข้อใดถูก',
  promptEn: 'Which is right?',
  options: ['1', '2', '3', '4'],
  contentHash: `0x${'c'.repeat(64)}`,
  revealedAnswerIndex: 1,
  revealedAnswerText: '2',
  answerCommitment: `0x${'d'.repeat(64)}`,
  totalAnswers: 2,
  correctAnswers: 1,
};

/**
 * The snapshot as it exists on disk: plain JSON values, not the bigint-rich
 * in-memory `IndexedBlock` shape (JSON has no bigint).
 */
const UNSIGNED = {
  latestBlockHeight: 42,
  impactTreasuryWei: '1234',
  blocks: {
    '42': {
      timestamp: 1_700_000_000,
      winner: `0x${'a'.repeat(40)}`,
      winnerAmountWei: '40',
      impactAmountWei: '10',
      txHash: `0x${'b'.repeat(64)}`,
      miners: [],
      revealed: true,
      answerHash: null,
    },
  },
  proposals: [],
  quizBlocks: [QUIZ_BLOCK],
} as unknown as Omit<FileEventSnapshot, 'signature' | 'signedAt' | 'publicKey'>;

beforeEach(() => {
  process.env.SNAPSHOT_SIGNING_KEY = SIGNING_KEY;
  delete process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY;
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const original = ORIGINAL_ENV.get(key);
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});

/** Signs the fixture and trusts the public key embedded by `signSnapshot`. */
async function signFixture(): Promise<FileEventSnapshot> {
  const signed = await signSnapshot(UNSIGNED);
  process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = signed.publicKey;
  return signed;
}

/** Simulates JSON transport: the signed payload as the explorer receives it. */
function transport(snapshot: FileEventSnapshot): FileEventSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as FileEventSnapshot;
}

describe('signed snapshot exports', () => {
  it('exposes the signing/verification API and snapshot types from the package root', () => {
    expect(typeof signSnapshot).toBe('function');
    expect(typeof verifySnapshot).toBe('function');
    expect(EMPTY_EVENT_SNAPSHOT).toMatchObject({ latestBlockHeight: 0, blocks: {}, proposals: [] });
    // Compile-time check: the exported type is usable by consumers.
    const empty: FileEventSnapshot = EMPTY_EVENT_SNAPSHOT;
    expect(empty.impactTreasuryWei).toBe('0');
  });
});

describe('signSnapshot → verifySnapshot', () => {
  it('round-trips a signed snapshot and strips the signature fields', async () => {
    const signed = await signFixture();

    expect(signed.signature).toMatch(/^[0-9a-f]{128}$/);
    expect(signed.publicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(signed.signedAt).toBeGreaterThan(0);

    await expect(verifySnapshot(transport(signed))).resolves.toEqual(UNSIGNED);
  });

  it('round-trips a snapshot that omits the optional quizBlocks field', async () => {
    const unsigned = { latestBlockHeight: 1, impactTreasuryWei: '0', blocks: {}, proposals: [] };
    const signed = await signSnapshot(unsigned);
    process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = signed.publicKey;

    // JSON transport drops the absent field; the canonical message must stay
    // identical (the field is optional, not defaulted to an empty array).
    await expect(verifySnapshot(transport(signed))).resolves.toEqual(unsigned);
  });

  it('rejects a tampered block row', async () => {
    const signed = transport(await signFixture());
    const blocks = signed.blocks as unknown as Record<string, { winnerAmountWei: string }>;
    blocks['42']!.winnerAmountWei = '999';

    await expect(verifySnapshot(signed)).rejects.toThrow(/verification failed/);
  });

  it('rejects a tampered quiz block', async () => {
    const signed = transport(await signFixture());
    const quizBlocks = signed.quizBlocks as unknown as { promptEn: string }[];
    quizBlocks[0]!.promptEn = 'Tampered question?';

    await expect(verifySnapshot(signed)).rejects.toThrow(/verification failed/);
  });

  it('rejects a tampered signature', async () => {
    const signed = transport(await signFixture());
    const signature = `${signed.signature!.startsWith('0') ? '1' : '0'}${signed.signature!.slice(1)}`;

    await expect(verifySnapshot({ ...signed, signature })).rejects.toThrow();
  });

  it('rejects a snapshot signed by a different key', async () => {
    const signed = transport(await signFixture());
    process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = OTHER_PUBLIC_KEY;

    await expect(verifySnapshot(signed)).rejects.toThrow(/public key mismatch/);
  });

  it('rejects an unsigned snapshot', async () => {
    process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = OTHER_PUBLIC_KEY;

    await expect(verifySnapshot(UNSIGNED as FileEventSnapshot)).rejects.toThrow(/missing signature/);
  });
});

describe('environment guards', () => {
  it('throws when SNAPSHOT_SIGNING_KEY is not configured', async () => {
    delete process.env.SNAPSHOT_SIGNING_KEY;

    await expect(signSnapshot(UNSIGNED)).rejects.toThrow(/SNAPSHOT_SIGNING_KEY/);
  });

  it('throws when SNAPSHOT_SIGNING_KEY is not 32 bytes of hex', async () => {
    process.env.SNAPSHOT_SIGNING_KEY = 'zz'.repeat(32); // 64 chars, but not hex

    await expect(signSnapshot(UNSIGNED)).rejects.toThrow(/SNAPSHOT_SIGNING_KEY/);
  });

  it('throws when NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY is not configured', async () => {
    const signed = await signFixture();
    delete process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY;

    await expect(verifySnapshot(signed)).rejects.toThrow(/NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY/);
  });

  it('throws when NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY is not 32 bytes of hex', async () => {
    const signed = await signFixture();
    process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = 'not-a-key';

    await expect(verifySnapshot(signed)).rejects.toThrow(/NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY/);
  });
});
