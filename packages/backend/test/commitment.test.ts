import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  answerHashMatches,
  assertValidProblem,
  commitAnswer,
  toPublicProblem,
} from '../src/problem-bank/commitment.js';
import type { ProblemInput } from '../src/problem-bank/types.js';

/**
 * `src/problem-bank/commitment.ts` is the only thing standing between the
 * plaintext answer and the public (committable) problem file, so every branch
 * that decides "is this safe to publish" / "does this hash match" is pinned
 * here: the throw paths, the format guards and the constant-time comparison.
 */

const HEX64 = /^0x[0-9a-f]{64}$/;

function baseInput(overrides: Partial<ProblemInput> = {}): ProblemInput {
  return {
    blockHeight: 7,
    type: 'DETERMINISTIC',
    disciplines: ['math', 'science'],
    difficulty: 5,
    statement: { en: 'What is 2 + 2?', th: '2 + 2 เท่ากับเท่าไร' },
    answerPlain: '4',
    salt: 'pepper',
    ...overrides,
  };
}

describe('commitAnswer', () => {
  it('matches an independent sha256(answer + salt) digest', () => {
    const expected = `0x${createHash('sha256').update('4pepper', 'utf8').digest('hex')}`;
    expect(commitAnswer('4', 'pepper')).toBe(expected);
    expect(commitAnswer('4', 'pepper')).toMatch(HEX64);
  });

  it('is deterministic yet answer- and salt-sensitive', () => {
    const first = commitAnswer('4', 'pepper');
    expect(commitAnswer('4', 'pepper')).toBe(first);
    // Same answer, different salt → different commitment (the salt is what hides it).
    expect(commitAnswer('4', 'pepper2')).not.toBe(first);
    // Different answer, same salt → different commitment.
    expect(commitAnswer('5', 'pepper')).not.toBe(first);
  });

  it('refuses an empty answer or an empty salt', () => {
    expect(() => commitAnswer('', 'pepper')).toThrow('ANSWER_AND_SALT_REQUIRED');
    expect(() => commitAnswer('4', '')).toThrow('ANSWER_AND_SALT_REQUIRED');
    expect(() => commitAnswer('', '')).toThrow('ANSWER_AND_SALT_REQUIRED');
  });
});

describe('assertValidProblem', () => {
  it('accepts a well-formed problem', () => {
    expect(() => assertValidProblem(baseInput())).not.toThrow();
  });

  it.each([
    ['block height 0', { blockHeight: 0 }, 'INVALID_BLOCK_HEIGHT'],
    ['negative block height', { blockHeight: -3 }, 'INVALID_BLOCK_HEIGHT'],
    ['fractional block height', { blockHeight: 1.5 }, 'INVALID_BLOCK_HEIGHT'],
    ['unsafe block height', { blockHeight: Number.MAX_SAFE_INTEGER + 1 }, 'INVALID_BLOCK_HEIGHT'],
    ['unknown type', { type: 'MULTIPLE_CHOICE' as ProblemInput['type'] }, 'INVALID_PROBLEM_TYPE'],
    ['one discipline', { disciplines: ['math'] }, 'INVALID_DISCIPLINES'],
    ['five disciplines', { disciplines: ['a', 'b', 'c', 'd', 'e'] }, 'INVALID_DISCIPLINES'],
    ['blank discipline', { disciplines: ['math', '   '] }, 'INVALID_DISCIPLINES'],
    ['difficulty 0', { difficulty: 0 }, 'INVALID_DIFFICULTY'],
    ['difficulty 11', { difficulty: 11 }, 'INVALID_DIFFICULTY'],
    ['fractional difficulty', { difficulty: 4.5 }, 'INVALID_DIFFICULTY'],
    ['empty EN statement', { statement: { en: '   ', th: 'มีคำถาม' } }, 'INVALID_STATEMENT'],
    ['empty TH statement', { statement: { en: 'a question', th: '' } }, 'INVALID_STATEMENT'],
  ] as const)('rejects %s', (_label, overrides, code) => {
    expect(() => assertValidProblem(baseInput(overrides as Partial<ProblemInput>))).toThrow(code);
  });

  it('accepts the boundary difficulties and discipline counts', () => {
    for (const difficulty of [1, 10]) {
      expect(() => assertValidProblem(baseInput({ difficulty }))).not.toThrow();
    }
    expect(() => assertValidProblem(baseInput({ disciplines: ['math', 'science', 'thai', 'english'] }))).not.toThrow();
  });
});

describe('toPublicProblem', () => {
  it('publishes only the public fields — never the plaintext answer or the salt', () => {
    const input = baseInput();
    const publicProblem = toPublicProblem(input);

    expect(Object.keys(publicProblem).sort()).toEqual([
      'answerCommitHash',
      'blockHeight',
      'difficulty',
      'disciplines',
      'statement',
      'type',
    ]);
    expect(publicProblem.answerCommitHash).toBe(commitAnswer(input.answerPlain, input.salt));
    // The secret must not survive anywhere in the serialized public record.
    const serialized = JSON.stringify(publicProblem);
    expect(serialized).not.toContain('pepper');
    expect(serialized).not.toContain('"4"');
    expect(publicProblem).not.toHaveProperty('answerPlain');
    expect(publicProblem).not.toHaveProperty('salt');
  });

  it('copies the discipline list and statement instead of aliasing the input', () => {
    const input = baseInput();
    const publicProblem = toPublicProblem(input);
    (publicProblem.disciplines as string[]).push('art');
    (publicProblem.statement as { en: string }).en = 'tampered';

    expect(input.disciplines).toEqual(['math', 'science']);
    expect(input.statement.en).toBe('What is 2 + 2?');
  });

  it('still refuses to build a public record from an invalid input', () => {
    expect(() => toPublicProblem(baseInput({ difficulty: 99 }))).toThrow('INVALID_DIFFICULTY');
  });
});

describe('answerHashMatches', () => {
  const expected = commitAnswer('4', 'pepper');

  it('accepts the identical hash', () => {
    expect(answerHashMatches(expected, expected)).toBe(true);
  });

  it('accepts an upper-case spelling of the same bytes', () => {
    expect(answerHashMatches(expected, `0x${expected.slice(2).toUpperCase()}` as `0x${string}`)).toBe(true);
  });

  it('rejects a different hash', () => {
    expect(answerHashMatches(expected, commitAnswer('4', 'other'))).toBe(false);
  });

  it.each([
    ['missing 0x prefix', 'deadbeef'],
    ['too short', '0xabcd'],
    ['non-hex characters', `0x${'z'.repeat(64)}`],
    ['empty string', ''],
  ] as const)('rejects malformed input: %s', (_label, supplied) => {
    expect(answerHashMatches(expected, supplied as `0x${string}`)).toBe(false);
    expect(answerHashMatches(supplied as `0x${string}`, expected)).toBe(false);
  });
});
