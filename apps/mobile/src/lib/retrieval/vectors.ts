/**
 * Vector maths for on-device retrieval (AGENTS.md §5 — memory never leaves the
 * device).
 *
 * Pure functions with no I/O: they run in Node for unit tests and are reused by
 * whichever on-device embedder adapter is plugged in later. Anything that can
 * fail returns `null` instead of throwing — one malformed vector must never
 * break a chat turn.
 */

import type { ScoredItem } from './types';

/** Euclidean length. The zero vector returns 0 (it has no direction). */
export function vectorLength(vector: Float32Array): number {
  let sum = 0;
  for (const value of vector) {
    sum += value * value;
  }
  return Math.sqrt(sum);
}

/**
 * Unit-scales a vector. Returns a copy — the input is never mutated, because
 * callers keep the original for storage.
 *
 * The zero vector has no direction, so it is returned unchanged instead of
 * turning into NaN: callers detect it via `vectorLength(...) === 0`.
 */
export function normalizeVector(vector: Float32Array): Float32Array {
  const length = vectorLength(vector);
  if (length === 0 || !Number.isFinite(length)) {
    return Float32Array.from(vector);
  }
  const out = new Float32Array(vector.length);
  for (let index = 0; index < vector.length; index += 1) {
    out[index] = vector[index] / length;
  }
  return out;
}

/** Dot product, or `null` when the dimensions differ. */
export function dotProduct(a: Float32Array, b: Float32Array): number | null {
  if (a.length !== b.length) {
    return null;
  }
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) {
    sum += a[index] * b[index];
  }
  return sum;
}

/**
 * Cosine similarity in [-1, 1], or `null` when the two vectors are not
 * comparable: different dimensions, or either side is the zero vector.
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number | null {
  if (a.length !== b.length) {
    return null;
  }
  const denominator = vectorLength(a) * vectorLength(b);
  if (denominator === 0 || !Number.isFinite(denominator)) {
    return null;
  }
  const dot = dotProduct(a, b);
  if (dot === null || !Number.isFinite(dot)) {
    return null;
  }
  // Floating-point noise can push a perfect match slightly past 1.
  return Math.max(-1, Math.min(1, dot / denominator));
}

/**
 * Highest score first, at most `k` items. Items whose score is not a finite
 * number are dropped, and ties keep their input order (stable).
 */
export function topKByScore<T>(
  items: readonly T[],
  score: (item: T) => number,
  k: number,
): ScoredItem<T>[] {
  if (!Number.isFinite(k) || k <= 0) {
    return [];
  }
  return items
    .map((item, index) => ({ item, index, value: score(item) }))
    .filter((entry) => Number.isFinite(entry.value))
    .sort((a, b) => (b.value - a.value) || (a.index - b.index))
    .slice(0, Math.floor(k))
    .map((entry) => ({ item: entry.item, score: entry.value }));
}
