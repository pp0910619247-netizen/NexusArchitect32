import { useCallback, useEffect, useRef, useState } from 'react';

import { appendCommitment } from './commitments';
import type { AnswerErrorKind } from './feedback';
import type {
  AnswerStatus,
  ChainSummary,
  MiningSessionStatus,
  QuizChainDataSource,
  QuizQuestionView,
} from './types';
import { verifyDeviceIntegrity } from '../integrity';

export interface UseMiningResult {
  sessionStatus: MiningSessionStatus;
  answerStatus: AnswerStatus;
  /** Why the last submission failed, or `null`. */
  answerError: AnswerErrorKind | null;
  /** Correctness of the last accepted answer, or `null`. */
  lastAnswerCorrect: boolean | null;
  /** Node reachable? `null` until the first poll resolves. */
  nodeReachable: boolean | null;
  summary: ChainSummary | null;
  question: QuizQuestionView | null;
  /** Opens the session and polls immediately + on an interval. */
  start(): void;
  /** Closes the session and clears node data. */
  stop(): void;
  /** Re-poll now (pull-to-refresh). */
  refresh(): void;
  /**
   * Submits the chosen option; returns `true` when accepted by the node.
   * `miner` is the identity to credit (wallet address when available).
   */
  choose(choice: number, miner?: string): Promise<boolean>;
}

/**
 * Mining session state machine for the Mining tab, wired to a real
 * quiz-chain data source. Polls node status + the open block's question on
 * an interval while active, and posts answers for real.
 *
 * `dataSource === null` keeps the UI honest: offline empty states only —
 * no fake problems, heights or answers are ever invented.
 */
export function useMining(dataSource: QuizChainDataSource | null): UseMiningResult {
  const [sessionStatus, setSessionStatus] = useState<MiningSessionStatus>('idle');
  const [answerStatus, setAnswerStatus] = useState<AnswerStatus>('none');
  const [answerError, setAnswerError] = useState<AnswerErrorKind | null>(null);
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [nodeReachable, setNodeReachable] = useState<boolean | null>(null);
  const [summary, setSummary] = useState<ChainSummary | null>(null);
  const [question, setQuestion] = useState<QuizQuestionView | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const sourceRef = useRef(dataSource);
  sourceRef.current = dataSource;
  const mountedRef = useRef(true);
  const seenOpenHeightRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const poll = useCallback(async (): Promise<void> => {
    const source = sourceRef.current;
    if (source === null) {
      setNodeReachable(false);
      setSummary(null);
      setQuestion(null);
      return;
    }
    try {
      const [nextSummary, nextQuestion] = await Promise.all([
        source.fetchSummary(),
        source.fetchCurrentQuestion(),
      ]);
      if (!mountedRef.current) return;
      setNodeReachable(true);
      setSummary(nextSummary);
      setQuestion(nextQuestion);
      // A new open block = a fresh answer window (reset once per change).
      const openHeight = nextQuestion?.blockHeight ?? null;
      if (openHeight !== null && seenOpenHeightRef.current !== null && openHeight !== seenOpenHeightRef.current) {
        setAnswerStatus('none');
        setAnswerError(null);
        setLastAnswerCorrect(null);
      }
      if (openHeight !== null) seenOpenHeightRef.current = openHeight;
    } catch {
      if (!mountedRef.current) return;
      // Node unreachable → surface the offline state, keep previous data
      // greyed out rather than inventing anything.
      setNodeReachable(false);
    }
  }, []);

  const refresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  // Poll while the mining session is active; refreshTick forces one extra
  // pass (pull-to-refresh) even when idle.
  useEffect(() => {
    if (sessionStatus !== 'mining' && refreshTick === 0) return;
    void poll();
    if (sessionStatus !== 'mining') return;
    const interval = setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [sessionStatus, refreshTick, poll]);

  const start = useCallback(() => {
    setSessionStatus('mining');
    setRefreshTick((tick) => tick + 1);
  }, []);

  const stop = useCallback(() => {
    setSessionStatus('idle');
    setQuestion(null);
    setSummary(null);
    setNodeReachable(null);
    // A stopped session starts clean: the old answer state belongs to a
    // block that may already be sealed.
    setAnswerStatus('none');
    setAnswerError(null);
    setLastAnswerCorrect(null);
  }, []);

  const choose = useCallback(
    async (choice: number, miner?: string): Promise<boolean> => {
      // Verify device integrity before allowing mining
      const isTrusted = await verifyDeviceIntegrity();
      if (!isTrusted) {
        // Note: In a real app, this would show an alert/UI to the user
        console.warn('[Mining] Device not trusted for mining - blocking submission');
        return false;
      }

      const source = sourceRef.current;
      const current = question;
      if (
        source === null ||
        current === null ||
        answerStatus === 'submitting' ||
        answerStatus === 'submitted'
      ) {
        return false;
      }
      setAnswerStatus('submitting');
      setAnswerError(null);
      try {
        const outcome = await source.submitAnswer(current.blockHeight, choice, {
          ...(miner !== undefined && miner.trim().length > 0 ? { miner } : {}),
          onCommitted: (info) => {
            // Local-only record (secret never leaves the device).
            void appendCommitment({ ...info, at: Date.now() });
          },
        });
        if (!mountedRef.current) return false;
        if (outcome.ok) {
          setAnswerStatus('submitted');
          // Oracle-closed: correctness unknown until the block seals.
          setLastAnswerCorrect(null);
          return true;
        }
        setAnswerStatus('failed');
        setAnswerError(outcome.kind);
        return false;
      } catch {
        if (!mountedRef.current) return false;
        setAnswerStatus('failed');
        setAnswerError('network');
        return false;
      }
    },
    [answerStatus, question],
  );

  return {
    sessionStatus,
    answerStatus,
    answerError,
    lastAnswerCorrect,
    nodeReachable,
    summary,
    question,
    start,
    stop,
    refresh,
    choose,
  };
}

/** How often the active session re-polls the node. */
const POLL_INTERVAL_MS = 5_000;
