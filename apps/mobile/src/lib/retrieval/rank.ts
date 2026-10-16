/**
 * Hybrid retrieval over on-device documents (Memory Book records today).
 *
 * Two independent candidate sources are fused with reciprocal rank fusion
 * (RRF): a lexical keyword rank that always works, and — when an embedder is
 * supplied — a vector rank from the on-device model. RRF is used instead of
 * adding scores together because keyword coverage (0…1) and cosine similarity
 * live on different scales.
 *
 * Failure policy (AGENTS.md §8): the embedding step is best-effort. If the
 * model is missing, still loading, or returns unusable vectors, the lexical
 * rank stands alone — retrieval never blocks or fakes a reply.
 */

import { lexicalRank } from './lexical';
import type { RetrievalDocument, TextEmbedder } from './types';
import { cosineSimilarity, topKByScore } from './vectors';

/** RRF damping constant from the original Cormack et al. formulation. */
export const RRF_K = 60;

/** How many vector neighbours can enter the fusion (lexical rank is unbounded). */
export const VECTOR_CANDIDATES = 50;

export interface RankDocumentsInput {
  readonly query: string;
  readonly documents: readonly RetrievalDocument[];
  /** `null`/omitted while no on-device model is available — lexical only. */
  readonly embedder?: TextEmbedder | null;
  /** Optional cap; the best matches come first. */
  readonly limit?: number;
}

/**
 * Reciprocal rank fusion: each ranking contributes `1 / (k + rank)` per id
 * (rank starts at 1). Documents missing from a ranking simply contribute
 * nothing, so an id found by both sources rises above one found by either.
 */
export function reciprocalRankFusion(
  rankings: readonly (readonly string[])[],
  k: number = RRF_K,
): Map<string, number> {
  const fused = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => {
      fused.set(id, (fused.get(id) ?? 0) + 1 / (k + index + 1));
    });
  }
  return fused;
}

/**
 * Ids of the nearest documents, best first, or `null` when no usable vectors
 * came back (the caller then relies on the lexical rank alone).
 *
 * The query and every document are embedded in one call so an adapter can
 * batch them; a vector whose dimension does not match the model is dropped
 * rather than compared.
 */
async function vectorRanking(
  documents: readonly RetrievalDocument[],
  query: string,
  embedder: TextEmbedder,
): Promise<string[] | null> {
  let vectors: readonly (Float32Array | null)[];
  try {
    vectors = await embedder.embed([query, ...documents.map((document) => document.content)]);
  } catch {
    return null;
  }
  const queryVector = vectors[0];
  if (!(queryVector instanceof Float32Array) || queryVector.length !== embedder.dimension) {
    return null;
  }

  const scored = documents
    .map((document, index) => ({ document, vector: vectors[index + 1] }))
    .filter((entry): entry is { document: RetrievalDocument; vector: Float32Array } =>
      entry.vector instanceof Float32Array,
    )
    .map((entry) => ({ document: entry.document, similarity: cosineSimilarity(queryVector, entry.vector) }))
    .filter((entry): entry is { document: RetrievalDocument; similarity: number } =>
      entry.similarity !== null && entry.similarity > 0,
    );

  return topKByScore(scored, (entry) => entry.similarity, VECTOR_CANDIDATES).map(
    (entry) => entry.item.document.id,
  );
}

/**
 * Ranks documents against a query, best first.
 *
 * - Blank query, no documents, or no match at all → the input order is
 *   returned unchanged (callers keep their existing "newest first" behaviour).
 * - RRF is applied as a stable sort: documents that no source ranked keep
 *   their original relative order after the ranked ones.
 */
export async function rankDocuments(input: RankDocumentsInput): Promise<RetrievalDocument[]> {
  const { query, documents, embedder, limit } = input;
  if (query.trim().length === 0 || documents.length === 0) {
    return [...documents];
  }

  const lexical = lexicalRank(query, documents).map((document) => document.id);
  const vector = embedder ? await vectorRanking(documents, query, embedder) : null;

  const rankings = vector === null ? [lexical] : [lexical, vector];
  const fused = reciprocalRankFusion(rankings);
  if (fused.size === 0) {
    return [...documents];
  }

  const originalOrder = new Map(documents.map((document, index) => [document.id, index]));
  const ordered = [...documents].sort((a, b) => {
    const scoreA = fused.get(a.id) ?? 0;
    const scoreB = fused.get(b.id) ?? 0;
    if (scoreA !== scoreB) {
      return scoreB - scoreA;
    }
    return (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0);
  });

  if (limit === undefined) {
    return ordered;
  }
  return ordered.slice(0, Math.max(0, Math.floor(limit)));
}
