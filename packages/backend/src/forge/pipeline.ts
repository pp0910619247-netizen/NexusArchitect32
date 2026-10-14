/**
 * Knowledge Forge pipeline contracts (spec §5.3–5.4).
 *
 * Stage implementations (LLM calls, sandboxes, experts) are owner-gated and
 * injected; this module defines the item shape, the acceptance gate and the
 * resumable orchestrator so the pipeline is testable without any of them.
 */
import type { DisciplineCode, ForgeTierId } from '@nexus/shared';

export type ForgeFormat = 'exact-match' | 'multiple-choice' | 'multimodal';

export interface ForgeItem {
  readonly id: string;
  readonly tier: ForgeTierId;
  readonly disciplines: readonly DisciplineCode[];
  readonly format: ForgeFormat;
  /** 1–10 difficulty + IRT estimates after recalibration (null before). */
  readonly difficulty: number;
  readonly discrimination: number | null;
  readonly prompt: { readonly en: string; readonly th: string };
  readonly options: readonly string[] | null;
  readonly answerIndex: number | null;
  /** Envelope-encrypted reference; plaintext never stored here. */
  readonly answerEnvelope: string;
  readonly anticipatedErrors: readonly string[];
  readonly sources: readonly string[];
  readonly verifiedPaths: number;
  readonly expertApproved: boolean;
  readonly multimodal: boolean;
}

export interface GateInput {
  readonly item: ForgeItem;
  /** Tier pass-rate cap (MCQ already folded with the guessing floor). */
  readonly passRateCap: number;
  readonly solverPassRate: number;
  /** Majority answer when solvers consensus against the key (null = agree). */
  readonly consensusAgainstKey: string | null;
  readonly crossTruncationShown: boolean;
}

export type GateVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reasons: readonly string[] };

/**
 * Acceptance gate (spec §5.4). Every item must pass ALL checks:
 * verified paths ≥ 2, pass-rate ≤ cap, consensus-against-key resolved by an
 * expert, cross items prove irreplaceability, expert-gated disciplines signed.
 */
export function acceptanceGate(
  input: GateInput,
  requiresExpert: (code: DisciplineCode) => boolean,
): GateVerdict {
  const reasons: string[] = [];
  const { item } = input;
  if (item.verifiedPaths < 2) reasons.push('needs ≥2 independent verification paths');
  if (input.solverPassRate > input.passRateCap) {
    reasons.push(`pass-rate ${input.solverPassRate} above cap ${input.passRateCap}`);
  }
  if (input.consensusAgainstKey !== null && !item.expertApproved) {
    reasons.push('solver consensus against key requires expert review');
  }
  if (item.disciplines.length > 1 && !input.crossTruncationShown) {
    reasons.push('cross-discipline item must show truncation proof');
  }
  if (item.disciplines.some((code) => requiresExpert(code)) && !item.expertApproved) {
    reasons.push('expert-gated discipline requires human approval');
  }
  if (item.format === 'multiple-choice' && (item.options === null || item.options.length < 5)) {
    reasons.push('multiple-choice needs ≥5 options');
  }
  return reasons.length === 0 ? { ok: true } : { ok: false, reasons };
}

export type StageId =
  | 'plan'
  | 'generate'
  | 'dedup'
  | 'verify'
  | 'cascade'
  | 'adversarial'
  | 'critic'
  | 'expert'
  | 'commit';

export const STAGE_ORDER: readonly StageId[] = [
  'plan',
  'generate',
  'dedup',
  'verify',
  'cascade',
  'adversarial',
  'critic',
  'expert',
  'commit',
];

export interface JobState {
  readonly jobId: string;
  readonly tier: ForgeTierId;
  /** Next stage to run (resumable: persisted between runs). */
  readonly nextStage: StageId | null;
  readonly produced: number;
  readonly accepted: number;
  readonly rejected: number;
  readonly spentMicros: number;
  readonly error: string | null;
}

export interface RunLimits {
  /** Stop after this many accepted items (pilot gate). */
  readonly acceptTarget: number;
  /** Hard spend ceiling in micro-USD. */
  readonly budgetMicros: number;
}

/** Pure transition used by the orchestrator and its tests. */
export function nextJobState(
  state: JobState,
  stage: StageId,
  outcome: { acceptedDelta: number; rejectedDelta: number; spentMicros: number; failed?: string },
): JobState {
  const orderIndex = STAGE_ORDER.indexOf(stage);
  const nextStage = orderIndex < 0 || orderIndex + 1 >= STAGE_ORDER.length ? null : STAGE_ORDER[orderIndex + 1]!;
  return {
    ...state,
    nextStage,
    produced: state.produced + outcome.acceptedDelta + outcome.rejectedDelta,
    accepted: state.accepted + outcome.acceptedDelta,
    rejected: state.rejected + outcome.rejectedDelta,
    spentMicros: state.spentMicros + outcome.spentMicros,
    error: outcome.failed ?? null,
  };
}

/** Budget + target guard: stop when accepted target met or budget exhausted. */
export function shouldStop(state: JobState, limits: RunLimits): boolean {
  return state.accepted >= limits.acceptTarget || state.spentMicros >= limits.budgetMicros || state.error !== null;
}
