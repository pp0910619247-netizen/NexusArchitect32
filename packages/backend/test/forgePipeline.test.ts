import { describe, expect, it } from 'vitest';

import {
  acceptanceGate,
  nextJobState,
  shouldStop,
  STAGE_ORDER,
  type GateInput,
  type JobState,
} from '../src/forge/pipeline.js';

function item(overrides: Partial<GateInput['item']> = {}): GateInput['item'] {
  return {
    id: 'forge-000001',
    tier: 'ALPHA',
    disciplines: ['MATH'],
    format: 'exact-match',
    difficulty: 8,
    discrimination: null,
    prompt: { en: 'Prove …', th: 'จงพิสูจน์ …' },
    options: null,
    answerIndex: null,
    answerEnvelope: 'envelope:opaque',
    anticipatedErrors: ['sign error', 'off-by-one'],
    sources: ['doi:10.0000/example'],
    verifiedPaths: 2,
    expertApproved: false,
    multimodal: false,
    ...overrides,
  };
}

function gate(overrides: Partial<GateInput> = {}): GateInput {
  return {
    item: item(),
    passRateCap: 0.3,
    solverPassRate: 0.2,
    consensusAgainstKey: null,
    crossTruncationShown: true,
    ...overrides,
  };
}

const expertOf = (code: string) => ['BIO', 'MED', 'PSYN', 'PHIL', 'HIST', 'LING'].includes(code);

describe('acceptanceGate', () => {
  it('accepts a fully verified item (happy path)', () => {
    expect(acceptanceGate(gate(), expertOf)).toEqual({ ok: true });
  });

  it('rejects single-path verification and hot pass-rates (happy path)', () => {
    const verdict = acceptanceGate(
      gate({ item: item({ verifiedPaths: 1 }), solverPassRate: 0.9 }),
      expertOf,
    );
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reasons).toHaveLength(2);
  });

  it('forces expert review on consensus-against-key (edge)', () => {
    expect(acceptanceGate(gate({ consensusAgainstKey: 'B' }), expertOf).ok).toBe(false);
    expect(
      acceptanceGate(gate({ consensusAgainstKey: 'B', item: item({ expertApproved: true }) }), expertOf).ok,
    ).toBe(true);
  });

  it('forces truncation proof for cross items and experts for gated fields (edge)', () => {
    expect(
      acceptanceGate(gate({ item: item({ disciplines: ['MATH', 'PHYS'] }), crossTruncationShown: false }), expertOf).ok,
    ).toBe(false);
    expect(acceptanceGate(gate({ item: item({ disciplines: ['BIO'] }) }), expertOf).ok).toBe(false);
  });

  it('requires ≥5 options for multiple-choice (edge)', () => {
    expect(
      acceptanceGate(gate({ item: item({ format: 'multiple-choice', options: ['a', 'b'] }) }), expertOf).ok,
    ).toBe(false);
  });
});

describe('pipeline sequencing', () => {
  it('walks the nine stages in order (happy path)', () => {
    expect(STAGE_ORDER).toEqual([
      'plan',
      'generate',
      'dedup',
      'verify',
      'cascade',
      'adversarial',
      'critic',
      'expert',
      'commit',
    ]);
  });

  it('advances resumable state and accumulates counts (happy path)', () => {
    const start: JobState = {
      jobId: 'job-1',
      tier: 'ALPHA',
      nextStage: 'plan',
      produced: 0,
      accepted: 0,
      rejected: 0,
      spentMicros: 0,
      error: null,
    };
    const after = nextJobState(start, 'plan', { acceptedDelta: 2, rejectedDelta: 1, spentMicros: 500 });
    expect(after).toMatchObject({ nextStage: 'generate', produced: 3, accepted: 2, rejected: 1, spentMicros: 500 });
    const last = nextJobState(after, 'commit', { acceptedDelta: 0, rejectedDelta: 0, spentMicros: 0 });
    expect(last.nextStage).toBeNull();
  });

  it('stops on target, budget or error (edge)', () => {
    const base: JobState = {
      jobId: 'job-1',
      tier: 'ALPHA',
      nextStage: 'verify',
      produced: 5,
      accepted: 5,
      rejected: 0,
      spentMicros: 100,
      error: null,
    };
    expect(shouldStop(base, { acceptTarget: 5, budgetMicros: 1000 })).toBe(true);
    expect(shouldStop(base, { acceptTarget: 50, budgetMicros: 100 })).toBe(true);
    expect(shouldStop({ ...base, error: 'boom' }, { acceptTarget: 50, budgetMicros: 1000 })).toBe(true);
    expect(shouldStop({ ...base, accepted: 1 }, { acceptTarget: 50, budgetMicros: 1000 })).toBe(false);
  });
});
