import type {
  AnswerOutcome,
  ChainSummary,
  QuizChainDataSource,
  QuizQuestionView,
  SubmitAnswerOptions,
} from './types';

/**
 * HTTP bridge to the quiz-chain node (packages/backend `src/chain/server.ts`).
 *
 * All routes are read-only except `POST /api/answer`; no key or secret is
 * involved. The base URL comes from `EXPO_PUBLIC_QUIZ_CHAIN_URL` (bundled
 * via .env — see .env.example) or can be injected directly (tests).
 */

export const QUIZ_CHAIN_URL_ENV = 'EXPO_PUBLIC_QUIZ_CHAIN_URL';

/** Reads the configured node URL, or `null` when unset/blank. */
export function chainUrlFromEnv(): string | null {
  // Static dot access is required: babel-preset-expo only inlines EXPO_PUBLIC_*
  // values into release bundles for literal member expressions. A computed key
  // (process.env[QUIZ_CHAIN_URL_ENV]) is not inlined, which shipped release APKs
  // that could not reach any node.
  const value = process.env.EXPO_PUBLIC_QUIZ_CHAIN_URL?.trim();
  return value ? value.replace(/\/+$/, '') : null;
}

interface StatusResponse {
  readonly height?: number;
  readonly openHeight?: number;
  readonly lastMilestoneHeight?: number;
  readonly totalAttempts?: number;
}

interface CurrentQuestionResponse {
  readonly blockHeight?: number;
  readonly question?: {
    readonly id?: string;
    readonly disciplineId?: string;
    readonly disciplineTh?: string;
    readonly disciplineEn?: string;
    readonly difficulty?: number;
    readonly promptTh?: string;
    readonly promptEn?: string;
    readonly options?: readonly string[];
    readonly optionsEn?: readonly string[];
  };
}

interface AnswerResponse {
  readonly ok?: boolean;
  readonly accepted?: boolean;
  readonly error?: string;
  readonly commitmentHash?: string;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** How long a single node call may take before it counts as a network failure. */
export const QUIZ_CHAIN_TIMEOUT_MS = 10_000;

/** Fallback miner id when no wallet/account identity exists yet. */
const FALLBACK_MINER = 'expo-app';

/**
 * `fetch` with an abort-based timeout. Hermes has no `AbortSignal.timeout`,
 * so the controller + timer pattern is used; the timer is always cleared.
 */
async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), QUIZ_CHAIN_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** 24 random bytes as hex — comfortably above the node's 16-char minimum. */
export function randomHexSecret(): string {
  const bytes = new Uint8Array(24);
  const source = (globalThis as {
    crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
  }).crypto;
  if (source !== undefined && typeof source.getRandomValues === 'function') {
    source.getRandomValues(bytes);
  } else {
    // Hermes builds without a crypto global — best-effort blinding only.
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Builds a `QuizChainDataSource` over a running quiz-chain node.
 *
 * Network failures throw so the hook can distinguish "node reachable but
 * empty" (null question) from "node unreachable" (error → offline state).
 */
export function createQuizChainClient(baseUrl: string): QuizChainDataSource {
  const base = baseUrl.replace(/\/+$/, '');

  const getJson = async <T>(path: string): Promise<T> => {
    const response = await fetchWithTimeout(`${base}${path}`);
    if (!response.ok) {
      throw new Error(`QUIZ_CHAIN_HTTP_${response.status}`);
    }
    return (await response.json()) as T;
  };

  return {
    async fetchSummary(): Promise<ChainSummary> {
      const body = await getJson<StatusResponse>('/api/status');
      const height = asNumber(body.height);
      if (height === null) throw new Error('QUIZ_CHAIN_BAD_STATUS');
      return {
        height,
        openHeight: asNumber(body.openHeight),
        lastMilestoneHeight: asNumber(body.lastMilestoneHeight) ?? 0,
        totalAttempts: asNumber(body.totalAttempts) ?? 0,
      };
    },

    async fetchCurrentQuestion(): Promise<QuizQuestionView | null> {
      const response = await fetchWithTimeout(`${base}/api/question/current`);
      if (response.status === 404) return null; // node reachable, no open block
      if (!response.ok) throw new Error(`QUIZ_CHAIN_HTTP_${response.status}`);
      const body = (await response.json()) as CurrentQuestionResponse;
      const question = body.question;
      const blockHeight = asNumber(body.blockHeight);
      const id = asString(question?.id);
      const options = question?.options;
      if (question === undefined || blockHeight === null || id === null || !Array.isArray(options) || options.length === 0) {
        throw new Error('QUIZ_CHAIN_BAD_QUESTION');
      }
      return {
        id,
        blockHeight,
        disciplineId: asString(question.disciplineId) ?? '',
        disciplineTh: asString(question.disciplineTh) ?? '',
        disciplineEn: asString(question.disciplineEn) ?? '',
        difficulty: asNumber(question.difficulty) ?? 0,
        promptTh: asString(question.promptTh) ?? '',
        promptEn: asString(question.promptEn) ?? '',
        options: options.filter((option): option is string => typeof option === 'string'),
        optionsEn: Array.isArray(question.optionsEn)
          ? question.optionsEn.filter((option): option is string => typeof option === 'string')
          : [],
      };
    },

    async submitAnswer(
      blockHeight: number,
      choice: number,
      options?: SubmitAnswerOptions,
    ): Promise<AnswerOutcome> {
      // Blinding secret: never reuse a constant — a known secret lets anyone
      // precompute what the commitment would be for every option.
      const secret = options?.secret ?? randomHexSecret();
      const miner = options?.miner?.trim() || FALLBACK_MINER;
      let response: Response;
      try {
        response = await fetchWithTimeout(`${base}/api/answer`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ blockHeight, choice, miner, secret }),
        });
      } catch {
        return { ok: false, kind: 'network' };
      }
      if (response.status >= 500) {
        return { ok: false, kind: 'error' };
      }
      let body: AnswerResponse = {};
      try {
        body = (await response.json()) as AnswerResponse;
      } catch {
        // non-JSON body — fall through to status-based classification
      }
      if (response.ok && body.ok === true) {
        // Oracle-closed: any ok response means recorded; grading comes at seal.
        options?.onCommitted?.({
          blockHeight,
          choice,
          secret,
          commitmentHash: typeof body.commitmentHash === 'string' ? body.commitmentHash : null,
        });
        return { ok: true };
      }
      // 4xx: the node rejected the answer (closed window, wrong height, …)
      return { ok: false, kind: 'rejected' };
    },
  };
}

/** Default source from the bundled env var; `null` when not configured. */
export function defaultQuizChainSource(): QuizChainDataSource | null {
  const url = chainUrlFromEnv();
  return url === null ? null : createQuizChainClient(url);
}
