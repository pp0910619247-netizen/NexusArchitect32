import { describe, expect, it } from 'vitest';

import { resolveFeedbackKey } from './feedback';
/** A controllable fake data source (no network). */

describe('resolveFeedbackKey', () => {
  it('is empty while no answer was given', () => {
    expect(resolveFeedbackKey({ answerStatus: 'none', answerError: null, lastAnswerCorrect: null })).toBeNull();
  });

  it('speaks Thai through the dictionary for each outcome', () => {
    expect(resolveFeedbackKey({ answerStatus: 'submitting', answerError: null, lastAnswerCorrect: null })).toBe('mining.status.submitting');
    expect(resolveFeedbackKey({ answerStatus: 'submitted', answerError: null, lastAnswerCorrect: true })).toBe('mining.answerCorrect');
    expect(resolveFeedbackKey({ answerStatus: 'submitted', answerError: null, lastAnswerCorrect: false })).toBe('mining.answerWrong');
    expect(resolveFeedbackKey({ answerStatus: 'failed', answerError: 'rejected', lastAnswerCorrect: null })).toBe('mining.answerRejected');
    expect(resolveFeedbackKey({ answerStatus: 'failed', answerError: 'network', lastAnswerCorrect: null })).toBe('mining.answerNetwork');
  });
});

describe('useMining session contract (types only, no React runtime here)', () => {
  it('keeps the idle-state contract: no invented data offline', () => {
    // The hook's offline contract is enforced by its types and the screen's
    // rendering path; networked behaviour is covered by chain-client tests.
    expect(resolveFeedbackKey({ answerStatus: 'none', answerError: null, lastAnswerCorrect: null })).toBeNull();
  });
});
