import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminConsole } from '../src/chain/admin.js';
import { QuestionFactory } from '../src/chain/question-factory.js';
import { createDefaultRateLimiterRegistry, TokenBucketRateLimiter } from '../src/chain/rate-limiter.js';
import { buildChainApi } from '../src/chain/server.js';
import { QuizChain } from '../src/chain/quiz-chain.js';

/**
 * P1-1: the HTTP surface must be rate limited per key, and hitting a limit
 * must be observable to clients (429 + Retry-After + X-RateLimit-*). The
 * integration cases drive the real chain plugin (same registration path as
 * `server.ts` / `chain/node.ts`), not a mock request object.
 */

describe('TokenBucketRateLimiter (unit)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows the capacity burst, then rejects with a positive Retry-After', () => {
    const limiter = new TokenBucketRateLimiter({ capacity: 3, refillPerSecond: 1, keyPattern: 'test:{ip}' });

    const first = limiter.tryConsume('a');
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(2);
    expect(first.resetTimeSec).toBe(Math.ceil(1_700_000_000 + 1));

    expect(limiter.tryConsume('a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.tryConsume('a')).toMatchObject({ allowed: true, remaining: 0 });

    const blocked = limiter.tryConsume('a');
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBe(1);
    expect(blocked.resetTimeSec).toBe(Math.ceil(1_700_000_000 + 3));
  });

  it('refills at the configured rate and never exceeds capacity', () => {
    const limiter = new TokenBucketRateLimiter({ capacity: 2, refillPerSecond: 0.5, keyPattern: 'test:{ip}' });
    expect(limiter.tryConsume('a').allowed).toBe(true);
    expect(limiter.tryConsume('a').allowed).toBe(true);
    expect(limiter.tryConsume('a').allowed).toBe(false);
    expect(limiter.tryConsume('a').retryAfterSec).toBe(2);

    vi.advanceTimersByTime(2_000); // exactly one token
    expect(limiter.tryConsume('a')).toMatchObject({ allowed: true, remaining: 0 });

    vi.advanceTimersByTime(60_000); // long idle: capped at capacity
    expect(limiter.tryConsume('a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.tryConsume('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(limiter.tryConsume('a').allowed).toBe(false);
  });

  it('isolates buckets per key', () => {
    const limiter = new TokenBucketRateLimiter({ capacity: 1, refillPerSecond: 1 / 60, keyPattern: 'test:{ip}' });
    expect(limiter.tryConsume('miner-a').allowed).toBe(true);
    expect(limiter.tryConsume('miner-a').allowed).toBe(false);
    // A different miner/IP starts with a full bucket.
    expect(limiter.tryConsume('miner-b').allowed).toBe(true);
  });

  it('rejects invalid capacity/refill instead of dividing by zero', () => {
    expect(() => new TokenBucketRateLimiter({ capacity: 0, refillPerSecond: 1, keyPattern: 'x' }))
      .toThrow('RATE_LIMIT_BAD_CAPACITY');
    expect(() => new TokenBucketRateLimiter({ capacity: 1, refillPerSecond: 0, keyPattern: 'x' }))
      .toThrow('RATE_LIMIT_BAD_REFILL');
  });
});

interface Harness {
  readonly app: FastifyInstance;
  readonly chain: QuizChain;
  readonly dir: string;
}

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

/** Mirrors the production wiring: registry → plugin → routes. */
async function makeHarness(): Promise<Harness> {
  const dir = await mkdtemp(path.join(tmpdir(), 'rate-limit-'));
  const admin = new AdminConsole({ username: 'admin', password: 'pw-for-rate-limit-tests', dataDir: dir });
  await admin.initialize();
  const chain = new QuizChain({ baseDifficultyBits: 6 });
  const app = await buildChainApi({
    chain,
    admin,
    questionFactory: new QuestionFactory(),
    rateLimiterRegistry: createDefaultRateLimiterRegistry(),
    sealAndAdvance: async () => {
      if (chain.openQuestion === null) throw new Error('NO_OPEN_BLOCK');
      const sealed = chain.sealCurrentBlock();
      chain.startNextBlock('test');
      return { sealedHeight: sealed.height, nextHeight: chain.openHeight };
    },
  });
  await app.ready();

  cleanups.push(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { app, chain, dir };
}

function answerRequest(blockHeight: number, miner: string) {
  return {
    method: 'POST' as const,
    url: '/api/answer',
    headers: { 'x-miner-id': miner },
    payload: { blockHeight, miner, choice: 0 },
  };
}

describe('chain API rate limiting (integration)', () => {
  it('limits /api/answer after 10 requests per miner and returns 429 + headers', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('test');
    const height = chain.openHeight;

    for (let i = 0; i < 10; i += 1) {
      const response = await app.inject(answerRequest(height, 'miner-a'));
      expect(response.statusCode, `request ${i + 1}`).toBe(200);
      if (i === 0) {
        expect(response.headers['x-ratelimit-limit']).toBe('10');
        expect(response.headers['x-ratelimit-remaining']).toBe('9');
        expect(Number(response.headers['x-ratelimit-reset'])).toBeGreaterThan(Math.floor(Date.now() / 1000));
      }
    }

    const blocked = await app.inject(answerRequest(height, 'miner-a'));
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBe('60');
    expect(blocked.headers['x-ratelimit-limit']).toBe('10');
    expect(blocked.headers['x-ratelimit-remaining']).toBe('0');
    expect(Number(blocked.headers['x-ratelimit-reset'])).toBeGreaterThan(Math.floor(Date.now() / 1000));
    const body = blocked.json() as { error: string; retryAfterSec: number; messageTh: string };
    expect(body.error).toBe('RATE_LIMIT_EXCEEDED');
    expect(body.retryAfterSec).toBe(60);
    expect(body.messageTh.length).toBeGreaterThan(0);

    // Per-key isolation: a second miner is unaffected.
    const otherMiner = await app.inject(answerRequest(height, 'miner-b'));
    expect(otherMiner.statusCode).toBe(200);
    expect(otherMiner.headers['x-ratelimit-remaining']).toBe('9');

    // Unrelated routes have their own bucket and are NOT drained by /api/answer.
    const status = await app.inject({ method: 'GET', url: '/api/status' });
    expect(status.statusCode).toBe(200);
    expect(status.headers['x-ratelimit-limit']).toBe('30');
  });

  it('limits /api/admin/login to 5 attempts per IP (brute-force gate)', async () => {
    const { app } = await makeHarness();
    const payload = { username: 'admin', password: 'wrong-password' };

    for (let i = 0; i < 5; i += 1) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/login', payload });
      expect(response.statusCode, `attempt ${i + 1}`).toBe(401);
      expect(response.headers['x-ratelimit-limit']).toBe('5');
    }

    const blocked = await app.inject({ method: 'POST', url: '/api/admin/login', payload });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBe('300');
    expect(blocked.headers['x-ratelimit-limit']).toBe('5');
    expect(blocked.headers['x-ratelimit-remaining']).toBe('0');
    expect((blocked.json() as { error: string }).error).toBe('RATE_LIMIT_EXCEEDED');

    // Even the correct password is refused while the login bucket is empty,
    // so a leaked password cannot be brute-forced around the gate.
    const correct = await app.inject({
      method: 'POST',
      url: '/api/admin/login',
      payload: { username: 'admin', password: 'pw-for-rate-limit-tests' },
    });
    expect(correct.statusCode).toBe(429);
  });
});
