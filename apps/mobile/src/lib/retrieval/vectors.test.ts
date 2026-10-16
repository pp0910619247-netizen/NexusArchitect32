import { describe, expect, it } from 'vitest';

import { cosineSimilarity, dotProduct, normalizeVector, topKByScore, vectorLength } from './vectors';

describe('vectorLength', () => {
  it('measures a 3-4-5 triangle', () => {
    expect(vectorLength(new Float32Array([3, 4, 0]))).toBeCloseTo(5, 6);
  });

  it('reports 0 for the zero vector', () => {
    expect(vectorLength(new Float32Array([0, 0, 0]))).toBe(0);
  });
});

describe('normalizeVector', () => {
  it('scales to unit length and leaves the input untouched', () => {
    const original = new Float32Array([3, 4]);
    const unit = normalizeVector(original);
    expect(vectorLength(unit)).toBeCloseTo(1, 6);
    expect(Array.from(original)).toEqual([3, 4]);
  });

  it('returns the zero vector unchanged instead of NaN', () => {
    const unit = normalizeVector(new Float32Array([0, 0]));
    expect(Array.from(unit)).toEqual([0, 0]);
  });
});

describe('dotProduct', () => {
  it('multiplies matching dimensions', () => {
    expect(dotProduct(new Float32Array([1, 2, 3]), new Float32Array([4, 5, 6]))).toBe(32);
  });

  it('refuses mismatched dimensions', () => {
    expect(dotProduct(new Float32Array([1, 2]), new Float32Array([1, 2, 3]))).toBeNull();
  });
});

describe('cosineSimilarity', () => {
  it('is 1 for parallel vectors of different magnitudes', () => {
    const similarity = cosineSimilarity(new Float32Array([1, 0]), new Float32Array([9, 0]));
    expect(similarity).toBeCloseTo(1, 6);
  });

  it('is -1 for opposite vectors', () => {
    expect(cosineSimilarity(new Float32Array([1, 0]), new Float32Array([-1, 0]))).toBeCloseTo(-1, 6);
  });

  it('returns null for a zero vector', () => {
    expect(cosineSimilarity(new Float32Array([0, 0]), new Float32Array([1, 1]))).toBeNull();
  });

  it('returns null for mismatched dimensions', () => {
    expect(cosineSimilarity(new Float32Array([1, 1]), new Float32Array([1, 1, 1]))).toBeNull();
  });
});

describe('topKByScore', () => {
  const items = ['a', 'b', 'c'];
  const SCORES: Record<string, number> = { a: 0.5, b: 0.9, c: 0.1 };
  const score = (item: string): number => SCORES[item] ?? 0;

  it('sorts best first and honours k', () => {
    expect(topKByScore(items, score, 2).map((entry) => entry.item)).toEqual(['b', 'a']);
  });

  it('returns nothing for a non-positive k', () => {
    expect(topKByScore(items, score, 0)).toEqual([]);
    expect(topKByScore(items, score, -1)).toEqual([]);
  });

  it('drops non-finite scores and keeps ties in input order', () => {
    const ties = ['first', 'second', 'bad'];
    const tieScore = (item: string): number => (item === 'bad' ? Number.NaN : 1);
    expect(topKByScore(ties, tieScore, 5).map((entry) => entry.item)).toEqual(['first', 'second']);
  });
});
