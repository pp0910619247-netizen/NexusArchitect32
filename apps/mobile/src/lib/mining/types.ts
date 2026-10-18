/**
 * Mining tab contracts. The data source is injected so the screen works
 * offline today and talks to the quiz-chain node without UI changes.
 */

export type MiningSessionStatus = 'idle' | 'starting' | 'mining';

export type AnswerStatus = 'none' | 'submitting' | 'submitted' | 'failed';

/** Aggregated node status (`GET /api/status`), narrowed to what the UI shows. */
export interface ChainSummary {
  readonly height: number;
  /** Height of the currently open (being mined) block, or `null`. */
  readonly openHeight: number | null;
  /** Highest milestone height so far (0 when none). */
  readonly lastMilestoneHeight: number;
  readonly totalAttempts: number;
}

/** The quiz question revealed for the open block (`GET /api/question/current`). */
export interface QuizQuestionView {
  readonly id: string;
  readonly blockHeight: number;
  readonly disciplineId: string;
  readonly disciplineTh: string;
  readonly disciplineEn: string;
  readonly difficulty: number;
  readonly promptTh: string;
  readonly promptEn: string;
  readonly options: readonly string[];
  /**
   * English option texts, index-aligned with `options` (display-only data
   * derived from the public bank). Empty when the node has no EN available —
   * the UI then falls back to the Thai options.
   */
  readonly optionsEn: readonly string[];
}

/** Result of posting one answer (`POST /api/answer`).
 * Oracle-closed: the node records the answer but never grades it while the
 * block is open — correctness is published with the sealed block. */
export type AnswerOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly kind: 'rejected' | 'network' | 'error' };

/** Optional identity material for a submission (server blind commitment). */
export interface SubmitAnswerOptions {
  /** Stable miner id (wallet address preferred). Falls back to a device default. */
  readonly miner?: string;
  /** Blinding secret (≥16 chars); a fresh random one is generated when absent. */
  readonly secret?: string;
  /** Called with the commitment material once the node accepted the answer. */
  readonly onCommitted?: (info: {
    readonly blockHeight: number;
    readonly choice: number;
    readonly secret: string;
    readonly commitmentHash: string | null;
  }) => void;
}

/** Bridge to the quiz-chain node for status + question + answer traffic. */
export interface QuizChainDataSource {
  /** Node status summary. Throws on network/payload errors. */
  fetchSummary(): Promise<ChainSummary>;
  /**
   * The question for the open block, or `null` when no block is open
   * (HTTP 404 `NO_OPEN_BLOCK`). Throws on network/payload errors.
   */
  fetchCurrentQuestion(): Promise<QuizQuestionView | null>;
  /**
   * Submits the chosen option for the given block height. `options` carries
   * the miner identity and the blinding material (see SubmitAnswerOptions).
   * Throws on network errors; returns `ok: false` when the node rejected.
   */
  submitAnswer(
    blockHeight: number,
    choice: number,
    options?: SubmitAnswerOptions,
  ): Promise<AnswerOutcome>;
}
