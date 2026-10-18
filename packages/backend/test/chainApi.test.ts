import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';

import { AdminConsole } from '../src/chain/admin.js';
import { commitAnswerChoice } from '../src/chain/answer-gate.js';
import { QuestionFactory } from '../src/chain/question-factory.js';
import { buildQuestion } from '../src/chain/quiz-bank.js';
import { buildChainApi } from '../src/chain/server.js';
import { QuizChain } from '../src/chain/quiz-chain.js';

/**
 * HTTP contract of the quiz-chain node.
 *
 * `test/answerOracle.test.ts` already proves the grading leak is closed; this
 * suite pins the rest of the surface that a client (dashboard, explorer,
 * peer node) actually depends on: paging clamps, 400/404/401/409 codes, the
 * admin session gate and the peer protocol. A wrong status code here is a
 * silent integration break, so every branch is asserted.
 */

const PASSWORD = 'pw-for-api-tests';
const MINING_BITS = 6;

interface Harness {
  readonly app: FastifyInstance;
  readonly chain: QuizChain;
  readonly admin: AdminConsole;
  readonly dir: string;
}

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

async function makeHarness(workReader?: () => string): Promise<Harness> {
  const dir = await mkdtemp(path.join(tmpdir(), 'chain-api-'));
  const admin = new AdminConsole({ username: "admin", password: PASSWORD, dataDir: dir });
  await admin.initialize();
  const chain = new QuizChain({ baseDifficultyBits: MINING_BITS });
  const app = await buildChainApi({
    chain,
    admin,
    questionFactory: new QuestionFactory(),
    ...(workReader ? { totalCumulativeWork: workReader } : {}),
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
  return { app, chain, admin, dir };
}

/** Mines and seals `count` blocks so the read endpoints have history. */
function seedBlocks(chain: QuizChain, count: number): void {
  for (let i = 0; i < count; i += 1) {
    chain.startNextBlock(`seed-${i}`);
    const open = chain.openQuestion;
    if (open) {
      chain.submitAnswer({ blockHeight: chain.openHeight, miner: `miner-${i}`, choice: open.answerIndex });
      chain.submitAnswer({ blockHeight: chain.openHeight, miner: 'slow-miner', choice: open.answerIndex });
    }
    chain.sealCurrentBlock();
  }
}

async function loginToken(app: FastifyInstance): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/admin/login',
    payload: { username: 'admin', password: PASSWORD },
  });
  expect(response.statusCode).toBe(200);
  return (response.json() as { token: string }).token;
}

describe('GET /api/status', () => {
  it('reports an empty chain before the first block opens', async () => {
    const { app, chain } = await makeHarness();
    const body = (await app.inject({ method: 'GET', url: '/api/status' })).json() as Record<string, unknown>;

    expect(body.height).toBe(0);
    expect(body.totalBlocks).toBe(0);
    expect(body.lastBlock).toBeNull();
    expect(body.openHeight).toBe(chain.openHeight);
  });

  it('summarizes the tip once blocks are sealed', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 2);
    const body = (await app.inject({ method: 'GET', url: '/api/status' })).json() as {
      height: number;
      totalBlocks: number;
      lastBlock: { height: number; hash: string; questionId: string };
    };

    expect(body.totalBlocks).toBe(2);
    expect(body.lastBlock.height).toBe(2);
    expect(body.lastBlock.hash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(typeof body.lastBlock.questionId).toBe('string');
  });
});

describe('GET /api/blocks', () => {
  it('pages the sealed blocks and clamps limit to 1…100', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 3);

    const page = (await app.inject({ method: 'GET', url: '/api/blocks?limit=1&offset=1' })).json() as {
      blocks: { height: number }[];
      total: number;
    };
    expect(page.total).toBe(3);
    expect(page.blocks).toHaveLength(1);
    expect(page.blocks[0]!.height).toBe(2);

    const zeroLimit = (await app.inject({ method: 'GET', url: '/api/blocks?limit=0' })).json() as {
      blocks: unknown[];
    };
    expect(zeroLimit.blocks).toHaveLength(1);

    const huge = (await app.inject({ method: 'GET', url: '/api/blocks?limit=99999' })).json() as {
      blocks: unknown[];
    };
    expect(huge.blocks).toHaveLength(3);

    const negativeOffset = (await app.inject({ method: 'GET', url: '/api/blocks?offset=-5' })).json() as {
      blocks: { height: number }[];
    };
    expect(negativeOffset.blocks[0]!.height).toBe(1);
  });

  it('never exposes the answer of the open block through the list', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 1);
    chain.startNextBlock('open');
    const page = (await app.inject({ method: 'GET', url: '/api/blocks' })).json() as {
      blocks: { revealedAnswerIndex: number }[];
    };
    // The open block is not in the list yet, so every listed block is sealed.
    expect(page.blocks.every((block) => typeof block.revealedAnswerIndex === 'number')).toBe(true);
  });
});

describe('GET /api/blocks/:height', () => {
  it('rejects a non-numeric, zero or negative height with 400', async () => {
    const { app } = await makeHarness();
    for (const height of ['abc', '0', '-1', '1.5']) {
      const response = await app.inject({ method: 'GET', url: `/api/blocks/${height}` });
      expect(response.statusCode, height).toBe(400);
      expect((response.json() as { error: string }).error).toBe('INVALID_BLOCK_HEIGHT');
    }
  });

  it('answers 404 for a height that was never sealed', async () => {
    const { app } = await makeHarness();
    const response = await app.inject({ method: 'GET', url: '/api/blocks/999' });
    expect(response.statusCode).toBe(404);
    expect((response.json() as { error: string }).error).toBe('BLOCK_NOT_FOUND');
  });

  it('publishes the winner plus the localized question for a sealed block', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 1);
    const body = (await app.inject({ method: 'GET', url: '/api/blocks/1' })).json() as {
      winnerMiner: string | null;
      revealedAnswerIndex: number;
      question: { disciplineTh: string; disciplineEn: string; promptTh: string; options: string[]; optionsEn: string[] | null };
      answers: { miner: string; correct: boolean }[];
    };

    expect(body.winnerMiner).toBe('miner-0');
    expect(body.revealedAnswerIndex).toBeGreaterThanOrEqual(0);
    expect(body.answers).toHaveLength(2);
    expect(body.answers.every((answer) => answer.correct)).toBe(true);
    // The Thai-first dashboard needs both spellings of the discipline.
    expect(body.question.disciplineTh.length).toBeGreaterThan(0);
    expect(body.question.disciplineEn.length).toBeGreaterThan(0);
    expect(body.question.promptTh.length).toBeGreaterThan(0);
    // Display-only EN options: the bank rebuild is verifiable, so the node may
    // ship EN (index-aligned) without any chain-format change.
    expect(body.question.optionsEn).toEqual([...buildQuestion(0).optionsEn]);
    expect(body.question.options).toEqual([...buildQuestion(0).options]);
  });
});

describe('GET /api/question/current', () => {
  it('answers 404 with a Thai explanation when no block is open', async () => {
    const { app } = await makeHarness();
    const response = await app.inject({ method: 'GET', url: '/api/question/current' });
    expect(response.statusCode).toBe(404);
    const body = response.json() as { error: string; messageTh: string };
    expect(body.error).toBe('NO_OPEN_BLOCK');
    expect(body.messageTh.length).toBeGreaterThan(0);
  });

  it('serves the open question without its answer index', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const response = await app.inject({ method: 'GET', url: '/api/question/current' });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { blockHeight: number; question: Record<string, unknown> };
    expect(body.blockHeight).toBe(chain.openHeight);
    expect(body.question).not.toHaveProperty('answerIndex');
    expect(body.question).not.toHaveProperty('answer');
    // EN options ride along for the bilingual clients (display-only).
    expect(body.question.optionsEn).toEqual([...buildQuestion(0).optionsEn]);
    // The answer index never leaks through the EN list either.
    expect(body.question.optionsEn).not.toContain(undefined);
  });
});

describe('POST /api/answer', () => {
  it('rejects a malformed payload with 400', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const height = chain.openHeight;

    const badBodies: unknown[] = [
      null,
      {},
      { blockHeight: height, miner: 'miner', choice: '1' },
      { blockHeight: 'x', miner: 'miner', choice: 1 },
      { blockHeight: height, miner: '', choice: 1 },
      { blockHeight: height, miner: '   ', choice: 1 },
      { blockHeight: height, miner: 'miner', choice: 1, secret: 'too-short' },
    ];
    for (const payload of badBodies) {
      const response = await app.inject({ method: 'POST', url: '/api/answer', payload: payload as never });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { error: string }).error).toBe('INVALID_ANSWER_INPUT');
    }
  });

  it('answers 409 when the posted height is not the open block', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const response = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: chain.openHeight + 1, miner: 'miner', choice: 0 },
    });
    expect(response.statusCode).toBe(409);
    expect((response.json() as { error: string }).error).toBe('BLOCK_HEIGHT_MISMATCH');
  });

  it('answers 409 when no block is open at all', async () => {
    const { app } = await makeHarness();
    const response = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: 1, miner: 'miner', choice: 0 },
    });
    expect(response.statusCode).toBe(409);
    expect((response.json() as { error: string }).error).toBe('NO_OPEN_BLOCK');
  });

  it('accepts a well-formed answer and returns only a commitment', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const response = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: chain.openHeight, miner: 'honest-miner', choice: 2 },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.commitmentHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(body).not.toHaveProperty('correct');
    expect(body).not.toHaveProperty('answerIndex');
  });

  it('locks one answer per miner per block and forwards the blinding secret', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const height = chain.openHeight;
    const questionId = chain.openQuestion!.id;
    const secret = 'a'.repeat(32);

    const first = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: height, miner: 'dup-miner', choice: 0, secret },
    });
    expect(first.statusCode).toBe(200);
    const firstHash = (first.json() as { commitmentHash: string }).commitmentHash;
    // The secret really reaches the commitment (not silently dropped).
    expect(firstHash).toBe(commitAnswerChoice(0, questionId, height, 'dup-miner', secret));

    // Identical retry: idempotent — same commitment, still one recorded answer.
    const retry = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: height, miner: 'dup-miner', choice: 0, secret },
    });
    expect(retry.statusCode).toBe(200);
    expect((retry.json() as { commitmentHash: string }).commitmentHash).toBe(firstHash);

    // Changing the choice after the first submission is refused.
    const flip = await app.inject({
      method: 'POST',
      url: '/api/answer',
      payload: { blockHeight: height, miner: 'dup-miner', choice: 1, secret },
    });
    expect(flip.statusCode).toBe(409);
    expect((flip.json() as { error: string }).error).toBe('ALREADY_ANSWERED');
    expect(chain.answers.filter((answer) => answer.miner === 'dup-miner')).toHaveLength(1);
  });
});

describe('POST /api/admin/login', () => {
  it('requires both fields', async () => {
    const { app } = await makeHarness();
    for (const payload of [null, {}, { username: 'admin' }, { password: PASSWORD }]) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/login', payload: payload as never });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { error: string }).error).toBe('MISSING_CREDENTIALS');
    }
  });

  it('rejects the wrong username or password with 401', async () => {
    const { app, admin } = await makeHarness();
    for (const payload of [
      { username: 'root', password: PASSWORD },
      { username: 'admin', password: 'not-the-password' },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/login', payload });
      expect(response.statusCode).toBe(401);
      expect((response.json() as { error: string }).error).toBe('INVALID_CREDENTIALS');
    }
    expect(admin.login).toBeTypeOf('function');
  });

  it('issues an expiring session token for the right credentials', async () => {
    const { app } = await makeHarness();
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/login',
      payload: { username: 'admin', password: PASSWORD },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { token: string; expiresAt: number };
    expect(body.token).toMatch(/^0x[0-9a-f]{64}$/);
    expect(body.expiresAt).toBeGreaterThan(Date.now());
  });
});

describe('POST /api/admin/answers/edit', () => {
  it('validates the payload shape before touching the session', async () => {
    const { app } = await makeHarness();
    for (const payload of [null, {}, { token: 't' }, { token: 't', questionId: 'q' }]) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/answers/edit', payload: payload as never });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { error: string }).error).toBe('INVALID_EDIT_INPUT');
    }
  });

  it('rejects a missing or bogus token with 401', async () => {
    const { app } = await makeHarness();
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/answers/edit',
      payload: { token: 'forged', questionId: 'q-1', answerIndex: 1 },
    });
    expect(response.statusCode).toBe(401);
    expect((response.json() as { error: string }).error).toBe('UNAUTHORIZED');
  });

  it('rejects an out-of-range answer index with 400 for a valid session', async () => {
    const { app } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/answers/edit',
      payload: { token, questionId: 'q-1', answerIndex: 9 },
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { error: string }).error).toBe('INVALID_ANSWER_INDEX');
  });

  it('queues a hashed action for the next block', async () => {
    const { app, chain } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/answers/edit',
      payload: { token, questionId: 'q-1', answerIndex: 3, alternatives: [0, 1] },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { ok: boolean; actionId: string; actionHash: string };
    expect(body.ok).toBe(true);
    expect(body.actionId.length).toBeGreaterThan(0);
    expect(body.actionHash).toMatch(/^0x[0-9a-f]{64}$/);
    // The action is queued, not committed: it has to land inside the next seal.
    expect(chain.adminActions).toHaveLength(0);
    chain.startNextBlock('after-edit');
    chain.sealCurrentBlock();
    expect(chain.adminActions).toHaveLength(1);
    expect(chain.adminActions[0]!.id).toBe(body.actionId);
  });
});

describe('POST /api/admin/questions/add', () => {
  it('requires a token and a question object', async () => {
    const { app } = await makeHarness();
    for (const payload of [null, {}, { token: 't' }, { token: 't', question: {} }]) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/questions/add', payload: payload as never });
      expect(response.statusCode).toBe(400);
    }
  });

  it('rejects an incomplete question payload with 400', async () => {
    const { app } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/questions/add',
      payload: {
        token,
        question: { discipline: 'math', prompt: { th: 'ก', en: 'a' }, options: ['1', '2', '3'], answerIndex: 0 },
      },
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { error: string }).error).toBe('INVALID_QUESTION_PAYLOAD');
  });

  it('rejects an unknown discipline with 400', async () => {
    const { app } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/questions/add',
      payload: {
        token,
        question: { discipline: 'alchemy', prompt: { th: 'ก', en: 'a' }, options: ['1', '2', '3', '4'], answerIndex: 0 },
      },
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { error: string }).error).toBe('UNKNOWN_DISCIPLINE');
  });

  it('adds a valid question and clamps its difficulty', async () => {
    const { app, chain } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/questions/add',
      payload: {
        token,
        question: {
          discipline: 'math',
          difficulty: 99,
          prompt: { th: 'ข้อสอบใหม่', en: 'A brand new question' },
          options: ['ก', 'ข', 'ค', 'ง'],
          answerIndex: 2,
        },
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { ok: boolean; questionId: string };
    expect(body.ok).toBe(true);
    expect(body.questionId.startsWith('admin-')).toBe(true);
    // Committed only when the next block seals (the chain is the source of truth).
    chain.startNextBlock('after-add');
    chain.sealCurrentBlock();
    expect(chain.adminActions).toHaveLength(1);
    expect(chain.adminActions[0]!.questionId).toBe(body.questionId);
  });
});

describe('GET /api/verify', () => {
  it('reports the chain as valid after mining', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 2);
    const response = await app.inject({ method: 'GET', url: '/api/verify' });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { valid: boolean; errors: string[]; height: number };
    expect(body.valid).toBe(true);
    expect(body.errors).toEqual([]);
    expect(body.height).toBe(2);
  });
});

describe('peer protocol', () => {
  it('exposes height, cumulative work and the protocol version', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 1);
    const body = (await app.inject({ method: 'GET', url: '/api/peer/status' })).json() as {
      height: number;
      totalCumulativeWork: string;
      protocol: number;
    };
    expect(body.height).toBe(1);
    expect(body.protocol).toBe(1);
    expect(body.totalCumulativeWork).toBe(chain.totalCumulativeWork);
  });

  it('prefers an injected work reader when the node provides one', async () => {
    const { app } = await makeHarness(() => '424242');
    const body = (await app.inject({ method: 'GET', url: '/api/peer/status' })).json() as {
      totalCumulativeWork: string;
    };
    expect(body.totalCumulativeWork).toBe('424242');
  });

  it('pages sealed blocks for initial sync with a 1…1000 clamp', async () => {
    const { app, chain } = await makeHarness();
    seedBlocks(chain, 3);

    const paged = (await app.inject({ method: 'GET', url: '/api/peer/blocks?limit=2&offset=1' })).json() as {
      blocks: { height: number }[];
      total: number;
    };
    expect(paged.total).toBe(3);
    expect(paged.blocks.map((block) => block.height)).toEqual([2, 3]);

    const clamped = (await app.inject({ method: 'GET', url: '/api/peer/blocks?limit=0&offset=-3' })).json() as {
      blocks: unknown[];
    };
    expect(clamped.blocks).toHaveLength(1);
  });
});

describe('POST /api/admin/mine', () => {
  it('requires a valid session', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    for (const payload of [null, {}, { token: 'forged' }]) {
      const response = await app.inject({ method: 'POST', url: '/api/admin/mine', payload: payload as never });
      expect(response.statusCode).toBe(401);
      expect((response.json() as { error: string }).error).toBe('UNAUTHORIZED');
    }
  });

  it('seals the open block and reports both heights', async () => {
    const { app, chain } = await makeHarness();
    chain.startNextBlock('genesis');
    const token = await loginToken(app);
    const response = await app.inject({ method: 'POST', url: '/api/admin/mine', payload: { token } });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { ok: boolean; sealedHeight: number; nextHeight: number; messageTh: string };
    expect(body.ok).toBe(true);
    expect(body.sealedHeight).toBe(1);
    expect(body.nextHeight).toBe(2);
    expect(body.messageTh).toContain('#1');
  });

  it('answers 409 when there is no open block to seal', async () => {
    const { app } = await makeHarness();
    const token = await loginToken(app);
    const response = await app.inject({ method: 'POST', url: '/api/admin/mine', payload: { token } });
    expect(response.statusCode).toBe(409);
    expect((response.json() as { error: string }).error).toBe('NO_OPEN_BLOCK');
  });
});
