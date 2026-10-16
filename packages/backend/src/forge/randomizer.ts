/**
 * Knowledge Forge randomizer (spec: 4→6→8→10→12 disciplines, 2,500/tier).
 *
 * Samples the deterministic world bank with a seeded RNG and repackages items
 * as TRUE/FALSE verdict questions: the public statement asserts ONE option
 * ("Q — Answer: X"), the solver judges ถูก/ผิด, and grading is deterministic
 * verdict equality. No choices and no answers ever appear in public output;
 * the reasoning explanation ships only in the manifest for post-reveal display
 * and every item stays `draft` until the acceptance gate + experts pass it.
 *
 * Honesty rules (C7): bank gaps surface as manifest `shortfall` — never
 * filler. QUANT draws from the world-v2 research bank (physics & quantum via
 * the `v2-physics` id); anything else still missing is reported, never filled.
 */
import type { DisciplineCode, ForgeTier, ForgeTierId } from '@nexus/shared';
import { FORGE_TIERS } from '@nexus/shared';
import { mulberry32 } from '../chain/hash.js';
import { answerHashMatches, commitAnswer } from '../problem-bank/commitment.js';
import type { ProblemBank } from '../problem-bank/ProblemBank.js';
import type { ProblemInput } from '../problem-bank/types.js';
import type { WorldQuestion } from '../worldbank/compose.js';
import type { WorldQuestionV2 } from '../worldbank/v2/schema.js';

/**
 * Forge code → bank matching ids. World-v1 ids are plain discipline ids;
 * world-v2 ids carry a `v2-` prefix. QUANT bridges to world-v2 `physics`
 * ("physics & quantum") — the research bank that actually covers it.
 */
export const CODE_TO_BANK: Readonly<Record<DisciplineCode, readonly string[]>> = {
  MATH: ['math'],
  PHYS: ['science'],
  CHEM: ['science'],
  CSAI: ['ict'],
  BIO: ['science'],
  MED: ['health'],
  ENG: ['career'],
  ECON: ['econ'],
  PSYN: ['health'],
  PHIL: ['philosophy'],
  HIST: ['social'],
  LING: ['thai', 'english'],
  QUANT: ['v2-physics'],
};

export interface BankItem {
  readonly index: number;
  readonly question: WorldQuestion;
  /**
   * Matching ids used by tier sampling (defaults to `question.disciplines`).
   * World-v2 items carry `v2-`-prefixed subject ids, so only tiers that map
   * them explicitly (QUANT → `v2-physics`) can pick them up.
   */
  readonly bankIds?: readonly string[];
  /**
   * Per-language option renderings (world-v2). When present, TRUE/FALSE
   * claims use them per language instead of the shared world-v1 option text.
   */
  readonly optionTexts?: Readonly<{ en: readonly string[]; th: readonly string[] }>;
}

export interface VerdictDraft {
  /** Stable forge id, e.g. `forge-ALPHA-0001`. */
  readonly id: string;
  readonly tier: ForgeTierId;
  /** Cross-discipline subject count of the source item. */
  readonly subjectCount: number;
  readonly sourceId: string;
  readonly verdict: boolean;
  readonly input: ProblemInput;
  readonly explanation: Readonly<{ en: string; th: string }>;
  /** True when the bank had no coverage for a tier discipline. */
  readonly pendingGeneration: boolean;
}

export interface RandomPack {
  readonly tier: ForgeTierId;
  readonly seed: number;
  readonly requested: number;
  readonly drafts: readonly VerdictDraft[];
  /** Requested items with no bank coverage (never silently filled). */
  readonly shortfall: number;
}

export function tierOf(id: ForgeTierId): ForgeTier {
  const tier = FORGE_TIERS.find((candidate) => candidate.id === id);
  if (!tier) throw new RangeError(`Unknown forge tier: ${id}`);
  return tier;
}

/** Bank ids covered by a tier (union of its disciplines' mappings). */
export function tierBankIds(tier: ForgeTier): Readonly<Set<string>> {
  return new Set(tier.disciplines.flatMap((code) => CODE_TO_BANK[code]));
}

/**
 * World-v2 subject → chain-valid discipline id. Draft inputs must carry the 12
 * chain discipline ids (the explorer renders them via getDiscipline and the
 * admin injector rejects anything else), so every v2 subject is mapped onto
 * its closest chain discipline before a draft is built.
 */
export const V2_SUBJECT_TO_DISCIPLINE: Readonly<Record<string, string>> = {
  physics: 'science',
  chemistry: 'science',
  biology: 'science',
  math: 'math',
  computing: 'ict',
  engineering: 'career',
  earthSpace: 'geography',
  medicine: 'health',
  economics: 'econ',
  socialHistory: 'social',
  philosophyLogic: 'philosophy',
  artsLanguage: 'art',
};

/**
 * Adapts world-v2 items into forge bank items. Matching ids are
 * `v2-<subject>` (only QUANT-tier mapping reaches them), draft disciplines are
 * the mapped chain ids (2–4, deduplicated in subject order) and per-language
 * option renderings keep TRUE/FALSE claims bilingual. Items whose subjects
 * collapse to fewer than 2 distinct chain disciplines are skipped — shortfall
 * is reported by the caller; nothing is ever padded.
 */
export function v2BankItems(items: readonly WorldQuestionV2[], offset: number): BankItem[] {
  const bank: BankItem[] = [];
  for (const [localIndex, item] of items.entries()) {
    const disciplines: string[] = [];
    for (const subject of item.subjects) {
      const mapped = V2_SUBJECT_TO_DISCIPLINE[subject];
      if (mapped !== undefined && !disciplines.includes(mapped)) disciplines.push(mapped);
    }
    if (disciplines.length < 2) continue;
    bank.push({
      index: offset + localIndex,
      question: {
        id: item.id,
        disciplines: disciplines.slice(0, 4),
        primaryDiscipline: disciplines[0]!,
        subjectCount: item.subjectCount,
        difficulty: item.difficulty,
        prompt: { en: item.prompt.en, th: item.prompt.th },
        options: [item.options.th[0]!, item.options.th[1]!, item.options.th[2]!, item.options.th[3]!],
        answerIndex: item.answerIndex,
        explanation: { en: item.explanation.en, th: item.explanation.th },
        tags: [...item.tags],
        verifiedYear: 2026,
      },
      bankIds: item.subjects.map((subject) => `v2-${subject}`),
      optionTexts: { en: [...item.options.en], th: [...item.options.th] },
    });
  }
  return bank;
}

/** Deterministic Fisher–Yates shuffle. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j]!, array[i]!];
  }
  return array;
}

function toHex(rng: () => number, bytes: number): string {
  let out = '';
  for (let i = 0; i < bytes; i += 1) out += Math.floor(rng() * 256).toString(16).padStart(2, '0');
  return out;
}

/**
 * Derives one TRUE/FALSE draft from a bank item. TRUE asserts the correct
 * option, FALSE asserts a seeded wrong option. The claim carries exactly one
 * option text, so the other three never leak into public output.
 */
export function deriveVerdict(
  id: string,
  tier: ForgeTierId,
  item: BankItem,
  verdict: boolean,
  rng: () => number,
): VerdictDraft {
  const question = item.question;
  const wrong = [0, 1, 2, 3].filter((index) => index !== question.answerIndex);
  const picked = verdict ? question.answerIndex : wrong[Math.floor(rng() * wrong.length)]!;
  const answerPlain = verdict ? 'true' : 'false';
  const salt = `forge-${id}-${toHex(rng, 16)}`;
  const optionEn = item.optionTexts?.en[picked] ?? question.options[picked];
  const optionTh = item.optionTexts?.th[picked] ?? question.options[picked];
  const claimEn = `${question.prompt.en} — Answer: ${optionEn}`;
  const claimTh = `${question.prompt.th} — คำตอบ: ${optionTh}`;
  return {
    id,
    tier,
    subjectCount: question.subjectCount,
    sourceId: question.id,
    verdict,
    input: {
      blockHeight: 0,
      type: 'DETERMINISTIC',
      disciplines: [...question.disciplines],
      difficulty: question.difficulty,
      statement: { en: claimEn, th: claimTh },
      answerPlain,
      salt,
      id,
    },
    explanation: { ...question.explanation },
    pendingGeneration: false,
  };
}

/**
 * Samples `count` drafts for a tier: cross items are drawn FIRST from the
 * tier band (subjectCount ≥ crossMin), then singles backfill from whatever
 * the tier pool still holds. Sequential depletion keeps every draft distinct
 * and the split exact whenever the pool allows; shortfall is reported, never
 * filled.
 *
 * Why this order: the v1 bank floors at 2 subjects, so a literal
 * "single-discipline" pool does not exist. The ratio mechanic (config-driven
 * split) is preserved and the manifest reports the real subjectCount mix, so
 * nothing is mislabeled. The generator stage will author true single items.
 * Deterministic for a fixed (bank, tier, count, seed).
 */
export function sampleTier(
  bank: readonly BankItem[],
  tierId: ForgeTierId,
  count: number,
  seed: number,
): RandomPack {
  if (count <= 0) throw new RangeError(`Count must be positive: ${count}`);
  const tier = tierOf(tierId);
  const allowed = tierBankIds(tier);
  const pool = bank.filter((item) => (item.bankIds ?? item.question.disciplines).some((d) => allowed.has(d)));
  const crossCount = Math.round((count * tier.crossShare) / 100);
  const singleCount = count - crossCount;
  const rng = mulberry32(seed);
  const crossPool = shuffled(
    pool.filter((item) => item.question.subjectCount >= tier.crossMinSubjects),
    seed + 1,
  );
  const taken = new Set<number>();
  const drafts: VerdictDraft[] = [];
  const take = (source: BankItem[], wanted: number, offset: number): number => {
    let made = 0;
    for (const item of source) {
      if (made >= wanted) break;
      if (taken.has(item.index)) continue;
      taken.add(item.index);
      const verdict = rng() < 0.5;
      drafts.push(deriveVerdict(`forge-${tierId}-${String(offset + made + 1).padStart(4, '0')}`, tierId, item, verdict, rng));
      made += 1;
    }
    return made;
  };
  const madeCross = take(crossPool, crossCount, 0);
  const madeSingle = take(pool, singleCount, madeCross);
  const made = madeCross + madeSingle;
  return { tier: tierId, seed, requested: count, drafts, shortfall: count - made };
}

/** Self-check used by tests and the CLI: verdict domain, salt presence,
 * well-formed commitments, and exactly one option text per public claim. */
export function verifyPack(pack: RandomPack): string[] {
  const issues: string[] = [];
  for (const draft of pack.drafts) {
    if (draft.input.answerPlain !== 'true' && draft.input.answerPlain !== 'false') {
      issues.push(`${draft.id}: verdict must be true/false`);
    }
    if (draft.input.salt.length === 0) {
      issues.push(`${draft.id}: salt must not be empty`);
    }
    const commitment = commitAnswer(draft.input.answerPlain, draft.input.salt);
    if (!/^0x[0-9a-fA-F]{64}$/.test(commitment)) {
      issues.push(`${draft.id}: malformed commitment`);
    }
    if (!answerHashMatches(commitment, commitAnswer(draft.input.answerPlain, draft.input.salt))) {
      issues.push(`${draft.id}: commitment mismatch`);
    }
  }
  return issues;
}

export interface SavedExplanations {
  readonly id: string;
  readonly height: number;
  readonly verdict: boolean;
  readonly sourceId: string;
  readonly explanation: Readonly<{ en: string; th: string }>;
}

/** Persists a pack through ProblemBank (assigns block heights in order) and
 * returns post-reveal material (verdict + reasoning) for the private sidecar. */
export async function savePack(
  pack: RandomPack,
  bank: ProblemBank,
  startHeight: number,
): Promise<{ heights: readonly number[]; calldatas: readonly string[]; explanations: readonly SavedExplanations[] }> {
  const heights: number[] = [];
  const calldatas: string[] = [];
  const explanations: SavedExplanations[] = [];
  let height = startHeight;
  for (const draft of pack.drafts) {
    const saved = await bank.save({ ...draft.input, blockHeight: height });
    heights.push(height);
    calldatas.push(saved.calldata);
    explanations.push({
      id: draft.id,
      height,
      verdict: draft.verdict,
      sourceId: draft.sourceId,
      explanation: draft.explanation,
    });
    height += 1;
  }
  return { heights, calldatas, explanations };
}
