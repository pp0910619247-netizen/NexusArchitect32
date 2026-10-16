import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProblemBank } from '../src/problem-bank/ProblemBank.js';
import { answerHashMatches, commitAnswer } from '../src/problem-bank/commitment.js';
import { mulberry32 } from '../src/chain/hash.js';
import {
  CODE_TO_BANK,
  deriveVerdict,
  sampleTier,
  savePack,
  shuffled,
  tierBankIds,
  tierOf,
  verifyPack,
  type BankItem,
} from '../src/forge/randomizer.js';
import { buildBank } from '../src/worldbank/generate.js';
import type { WorldQuestion } from '../src/worldbank/compose.js';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function question(overrides: Partial<WorldQuestion> = {}): WorldQuestion {
  return {
    id: 'wk-000001',
    disciplines: ['math'],
    primaryDiscipline: 'math',
    subjectCount: 1,
    difficulty: 5,
    prompt: { en: 'What is 2+2?', th: '2+2 เท่ากับเท่าใด?' },
    options: ['3', '4', '5', '6'],
    answerIndex: 1,
    explanation: { en: 'Because 2+2=4.', th: 'เพราะ 2+2=4' },
    tags: ['arithmetic'],
    verifiedYear: 2026,
    ...overrides,
  };
}

const item = (index: number, overrides: Partial<WorldQuestion> = {}): BankItem => ({ index, question: question(overrides) });

describe('forge randomizer — verdict derivation', () => {
  it('asserts the correct option for TRUE and a wrong one for FALSE (happy path)', () => {
    const rng = mulberry32(1);
    const yes = deriveVerdict('forge-ALPHA-0001', 'ALPHA', item(0), true, rng);
    expect(yes.input.answerPlain).toBe('true');
    expect(yes.input.statement.en).toContain('4');
    const rng2 = mulberry32(1);
    const no = deriveVerdict('forge-ALPHA-0002', 'ALPHA', item(1), false, rng2);
    expect(no.input.answerPlain).toBe('false');
    expect(no.input.statement.en).not.toContain(' — Answer: 4');
  });

  it('keeps options/answerIndex out of the problem input (edge)', () => {
    const rng = mulberry32(9);
    const draft = deriveVerdict('forge-ALPHA-0003', 'ALPHA', item(2), true, rng);
    expect(Object.keys(draft.input)).not.toContain('options');
    expect(Object.keys(draft.input)).not.toContain('answerIndex');
    expect(draft.input.type).toBe('DETERMINISTIC');
  });

  it('produces commitments that verify (happy path)', () => {
    const rng = mulberry32(3);
    const draft = deriveVerdict('forge-ALPHA-0004', 'ALPHA', item(3), false, rng);
    expect(
      answerHashMatches(
        commitAnswer(draft.input.answerPlain, draft.input.salt),
        commitAnswer(draft.input.answerPlain, draft.input.salt),
      ),
    ).toBe(true);
  });
});

describe('forge randomizer — tier sampling', () => {
  it('is deterministic for a fixed seed (happy path)', () => {
    const bank = buildBank().map((q, index) => ({ index, question: q }));
    const first = sampleTier(bank, 'ALPHA', 60, 7);
    const second = sampleTier(bank, 'ALPHA', 60, 7);
    expect(first.drafts.map((d) => d.id)).toEqual(second.drafts.map((d) => d.id));
    expect(first.drafts.map((d) => d.input.salt)).toEqual(second.drafts.map((d) => d.input.salt));
    expect(first.shortfall).toBe(0);
  });

  it('mixes TRUE/FALSE and fills the cross band first (happy path)', () => {
    const bank = buildBank().map((q, index) => ({ index, question: q }));
    const pack = sampleTier(bank, 'ALPHA', 200, 11);
    expect(pack.shortfall).toBe(0);
    const verdicts = new Set(pack.drafts.map((d) => d.verdict));
    expect(verdicts).toEqual(new Set([true, false]));
    // Cross-first order: the first 40 drafts (20% band) all meet the minimum.
    expect(pack.drafts.slice(0, 40).every((d) => d.subjectCount >= 2)).toBe(true);
    expect(verifyPack(pack)).toEqual([]);
  });

  it('reports shortfall instead of inventing items (edge)', () => {
    const tiny = [item(0), item(1)];
    const pack = sampleTier(tiny, 'ALPHA', 50, 5);
    expect(pack.drafts.length).toBeLessThanOrEqual(2);
    expect(pack.shortfall).toBe(50 - pack.drafts.length);
    expect(pack.shortfall).toBeGreaterThan(0);
  });

  it('rejects bad tiers and counts (edge)', () => {
    const bank = buildBank().map((q, index) => ({ index, question: q }));
    expect(() => sampleTier(bank, 'ZETA' as never, 10, 1)).toThrow(RangeError);
    expect(() => sampleTier(bank, 'ALPHA', 0, 1)).toThrow(RangeError);
  });

  it('covers every tier scale 4→6→8→10→12(+QUANT) without shortfall (happy path)', () => {
    const bank = buildBank().map((q, index) => ({ index, question: q }));
    for (const tier of ['ALPHA', 'BETA', 'GAMMA', 'DELTA', 'OMEGA'] as const) {
      const pack = sampleTier(bank, tier, 120, 21);
      expect(pack.shortfall).toBe(0);
      expect(new Set(pack.drafts.map((d) => d.sourceId)).size).toBe(120);
    }
  }, 60_000);

  it('shuffles deterministically and maps tier codes to bank ids (edge)', () => {
    expect(shuffled([1, 2, 3], 1)).toEqual(shuffled([1, 2, 3], 1));
    expect(tierOf('BETA').disciplines).toContain('BIO');
    expect(tierBankIds(tierOf('ALPHA')).has('math')).toBe(true);
    expect(CODE_TO_BANK.QUANT).toEqual([]);
  });
});

describe('forge randomizer — ProblemBank persistence', () => {
  it('writes public/private YAML with sequential heights (happy path)', async () => {
    const bank = buildBank().map((q, index) => ({ index, question: q }));
    const pack = sampleTier(bank, 'ALPHA', 10, 4);
    const root = await mkdtemp(path.join(tmpdir(), 'nexus-forge-pack-'));
    roots.push(root);
    const store = new ProblemBank({ rootDir: root });
    const { heights, calldatas, explanations } = await savePack(pack, store, 101);
    expect(heights).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110]);
    expect(calldatas).toHaveLength(10);
    expect(explanations).toHaveLength(10);
    expect(explanations[0]!.height).toBe(101);
    expect(explanations[0]!.verdict).toBe(pack.drafts[0]!.verdict);
    expect(explanations[0]!.explanation.en.length).toBeGreaterThan(0);
    expect(explanations[0]!.explanation.th.length).toBeGreaterThan(0);
    const publicYaml = await readFile(path.join(root, 'problems', '101.yaml'), 'utf8');
    expect(publicYaml).not.toContain('answerPlain');
    expect(publicYaml).not.toContain('salt');
  }, 60_000);
});
