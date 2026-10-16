import type { TranslationKey } from '@nexus/shared';

/** Why the last submission failed. */
export type AnswerErrorKind = 'rejected' | 'network' | 'error';

export interface FeedbackInput {
  readonly answerStatus: 'none' | 'submitting' | 'submitted' | 'failed';
  readonly answerError: AnswerErrorKind | null;
  readonly lastAnswerCorrect: boolean | null;
}

/**
 * Picks the user-facing feedback translation key for the Mining screen.
 * Returns `null` when there is nothing to say (idle answer status).
 */
export function resolveFeedbackKey(input: FeedbackInput): TranslationKey | null {
  const { answerStatus, answerError, lastAnswerCorrect } = input;
  if (answerStatus === 'submitting') return 'mining.status.submitting';
  if (answerStatus === 'submitted' && lastAnswerCorrect === true) return 'mining.answerCorrect';
  if (answerStatus === 'submitted' && lastAnswerCorrect === false) return 'mining.answerWrong';
  if (answerStatus === 'failed' && answerError === 'rejected') return 'mining.answerRejected';
  if (answerStatus === 'failed' && answerError === 'network') return 'mining.answerNetwork';
  if (answerStatus === 'failed') return 'error.generic';
  return null;
}
