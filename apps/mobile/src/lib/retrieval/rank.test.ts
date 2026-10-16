import { describe, expect, it } from 'vitest';

import { rankDocuments, reciprocalRankFusion, RRF_K } from './rank';
import type { RetrievalDocument, TextEmbedder } from './types';

const RELEVANT: RetrievalDocument = { id: 'relevant', content: 'ฉันชอบกาแฟดำ' };
const IRRELEVANT: RetrievalDocument = { id: 'irrelevant', content: 'ฉันชอบชาเขียว' };
const LATTE: RetrievalDocument = { id: 'latte', content: 'ลาเต้' };
const MOCHA: RetrievalDocument = { id: 'mocha', content: 'มอคค่า' };

const QUERY = 'กาแฟ';

/** Deterministic stand-in for the on-device model: a fixed text → vector map. */
function fakeEmbedder(vectors: Record<string, number[]>, dimension = 2): TextEmbedder & {
  calls: string[][];
} {
  const calls: string[][] = [];
  return {
    id: 'test-embedder',
    dimension,
    calls,
    embed: async (texts) => {
      calls.push([...texts]);
      return texts.map((text) => {
        const vector = vectors[text];
        return vector ? new Float32Array(vector) : null;
      });
    },
  };
}

const COFFEE_VECTORS = {
  [QUERY]: [1, 0],
  [LATTE.content]: [0.1, 0.995],
  [MOCHA.content]: [1, 0],
};

describe('reciprocalRankFusion', () => {
  it('puts a document both sources ranked above one only a single source ranked', () => {
    const fused = reciprocalRankFusion([
      ['a', 'b'],
      ['b', 'c'],
    ]);
    expect(fused.get('b')).toBeCloseTo(1 / (RRF_K + 2) + 1 / (RRF_K + 1), 6);
    expect(fused.get('b')).toBeGreaterThan(fused.get('a') ?? 0);
    expect(fused.get('a')).toBeGreaterThan(fused.get('c') ?? 0);
  });

  it('is empty for no rankings', () => {
    expect(reciprocalRankFusion([]).size).toBe(0);
  });
});

describe('rankDocuments', () => {
  it('ranks the matching document first and keeps unranked ones after it', async () => {
    const ranked = await rankDocuments({ query: QUERY, documents: [IRRELEVANT, RELEVANT] });
    expect(ranked.map((document) => document.id)).toEqual(['relevant', 'irrelevant']);
  });

  it('leaves the order untouched for a blank query and never calls the embedder', async () => {
    const embedder = fakeEmbedder(COFFEE_VECTORS);
    const ranked = await rankDocuments({ query: '   ', documents: [IRRELEVANT, RELEVANT], embedder });
    expect(ranked.map((document) => document.id)).toEqual(['irrelevant', 'relevant']);
    expect(embedder.calls).toEqual([]);
  });

  it('returns no documents when there is nothing to rank', async () => {
    expect(await rankDocuments({ query: QUERY, documents: [] })).toEqual([]);
  });

  it('keeps the input order when nothing matches and no embedder is wired', async () => {
    const ranked = await rankDocuments({ query: 'มอเตอร์ไซค์', documents: [LATTE, MOCHA] });
    expect(ranked.map((document) => document.id)).toEqual(['latte', 'mocha']);
  });

  it('uses the embedding vectors to lift a semantically near document', async () => {
    const embedder = fakeEmbedder(COFFEE_VECTORS);
    const ranked = await rankDocuments({ query: QUERY, documents: [LATTE, MOCHA], embedder });
    expect(ranked.map((document) => document.id)).toEqual(['mocha', 'latte']);
    // One batched call: the query first, then every document in input order.
    expect(embedder.calls).toEqual([[QUERY, LATTE.content, MOCHA.content]]);
  });

  it('falls back to the lexical rank when the embedder throws', async () => {
    const failing: TextEmbedder = {
      id: 'broken',
      dimension: 2,
      embed: async () => {
        throw new Error('model not loaded');
      },
    };
    const ranked = await rankDocuments({ query: QUERY, documents: [IRRELEVANT, RELEVANT], embedder: failing });
    expect(ranked.map((document) => document.id)).toEqual(['relevant', 'irrelevant']);
  });

  it('falls back when the embedder cannot vectorise the query', async () => {
    const embedder = fakeEmbedder({ [LATTE.content]: [1, 0] });
    const ranked = await rankDocuments({ query: QUERY, documents: [LATTE, MOCHA], embedder });
    expect(ranked.map((document) => document.id)).toEqual(['latte', 'mocha']);
  });

  it('falls back when the vectors do not match the declared dimension', async () => {
    const embedder = fakeEmbedder(COFFEE_VECTORS, 3);
    const ranked = await rankDocuments({ query: QUERY, documents: [LATTE, MOCHA], embedder });
    expect(ranked.map((document) => document.id)).toEqual(['latte', 'mocha']);
  });

  it('honours limit and non-positive limits', async () => {
    const documents = [IRRELEVANT, LATTE, RELEVANT, MOCHA];
    const ranked = await rankDocuments({ query: QUERY, documents, limit: 2 });
    expect(ranked.map((document) => document.id)).toEqual(['relevant', 'irrelevant']);
    expect(await rankDocuments({ query: QUERY, documents, limit: 0 })).toEqual([]);
  });
});
