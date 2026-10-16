import { describe, expect, it } from 'vitest';

import { lexicalRank, lexicalScore, THAI_NGRAM_LENGTH, tokenize } from './lexical';

describe('tokenize', () => {
  it('keeps Latin and digit runs as lowercase words', () => {
    expect(tokenize('Black Coffee 2x')).toEqual(['black', 'coffee', '2x']);
  });

  it('splits Thai runs into overlapping n-grams', () => {
    const tokens = tokenize('กาแฟ');
    expect(tokens).toEqual(['กาแ', 'าแฟ']);
    expect(tokens[0]).toHaveLength(THAI_NGRAM_LENGTH);
  });

  it('keeps a Thai run shorter than the n-gram length whole', () => {
    expect(tokenize('ขอบ')).toEqual(['ขอบ']);
  });

  it('splits Thai and Latin inside one string and de-duplicates', () => {
    const tokens = tokenize('กาแฟ coffee กาแฟ');
    expect(tokens).toContain('coffee');
    expect(tokens.filter((token) => token === 'กาแ')).toHaveLength(1);
  });

  it('separates on punctuation and emoji', () => {
    // ชาเขียว is a 7-code-unit Thai run → five overlapping trigrams; the emoji
    // and punctuation only separate.
    const tokens = tokenize('กาแฟ, ชาเขียว ☕');
    expect(tokens).toEqual(['กาแ', 'าแฟ', 'ชาเ', 'าเข', 'เขี', 'ขีย', 'ียว']);
    expect(tokens).toHaveLength(7);
  });
});

describe('lexicalScore', () => {
  it('is 1 when every query token is present', () => {
    expect(lexicalScore(tokenize('กาแฟ'), tokenize('ฉันชอบกาแฟดำ'))).toBe(1);
  });

  it('is 0 when nothing matches', () => {
    expect(lexicalScore(tokenize('กาแฟ'), tokenize('ฉันชอบชาเขียว'))).toBe(0);
  });

  it('is 0 for an empty query', () => {
    expect(lexicalScore([], tokenize('กาแฟ'))).toBe(0);
  });

  it('counts partial coverage', () => {
    // The query tokenizes to three tokens (กาแ, าแฟ, ชา); the document has the
    // two coffee ones, so coverage is 2/3.
    const queryTokens = tokenize('กาแฟ ชา');
    expect(queryTokens).toHaveLength(3);
    expect(lexicalScore(queryTokens, tokenize('กาแฟดำ'))).toBeCloseTo(2 / 3, 6);
  });
});

describe('lexicalRank', () => {
  const coffee = { id: 'coffee', content: 'ฉันชอบกาแฟดำ' };
  const tea = { id: 'tea', content: 'ฉันชอบชาเขียว' };

  it('returns matching documents best first', () => {
    expect(lexicalRank('กาแฟ', [tea, coffee]).map((document) => document.id)).toEqual(['coffee']);
  });

  it('keeps the input order when scores tie (stable)', () => {
    const first = { id: 'first', content: 'กาแฟดำ' };
    const second = { id: 'second', content: 'กาแฟร้อน' };
    expect(lexicalRank('กาแฟ', [first, second]).map((document) => document.id)).toEqual([
      'first',
      'second',
    ]);
  });

  it('ranks nothing for a blank query', () => {
    expect(lexicalRank('   ', [coffee, tea])).toEqual([]);
  });

  it('matches English case-insensitively', () => {
    const doc = { id: 'english', content: 'I love Coffee' };
    expect(lexicalRank('coffee', [doc]).map((document) => document.id)).toEqual(['english']);
  });
});
