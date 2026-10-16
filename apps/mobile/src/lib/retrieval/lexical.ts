/**
 * Keyword scoring that works for English *and* Thai without a dictionary
 * (AGENTS.md §1: the system supports both from the first commit).
 *
 * Thai is written without word boundaries, so a whole Thai run would never
 * match a shorter query. Runs of Thai characters are therefore expanded into
 * overlapping 3-character n-grams (runs shorter than that stay whole), while
 * Latin/digit runs are kept as lowercase words.
 *
 * This layer is deliberately small and predictable. It already improves the
 * prompt today and stays useful as the lexical half of a hybrid rank once the
 * on-device embedding model is plugged in.
 */

import type { RetrievalDocument } from './types';

/** Length of the Thai n-grams this tokenizer emits. */
export const THAI_NGRAM_LENGTH = 3;

const THAI_CHAR = /[\u0E00-\u0E7F]/;
const LATIN_CHAR = /[0-9a-zA-Z]/;

function isThai(character: string): boolean {
  return THAI_CHAR.test(character);
}

function isLatin(character: string): boolean {
  return LATIN_CHAR.test(character);
}

/** Splits Thai runs into overlapping n-grams (deduplicated, order preserved). */
function thaiTokens(run: string): string[] {
  if (run.length <= THAI_NGRAM_LENGTH) {
    return [run];
  }
  const tokens = new Set<string>();
  for (let index = 0; index + THAI_NGRAM_LENGTH <= run.length; index += 1) {
    tokens.add(run.slice(index, index + THAI_NGRAM_LENGTH));
  }
  return [...tokens];
}

/**
 * Lowercase Latin/digit words + Thai n-grams, deduplicated.
 * Punctuation, emoji and whitespace separate tokens.
 */
export function tokenize(text: string): string[] {
  const tokens = new Set<string>();
  let latinRun = '';
  let thaiRun = '';

  const flush = (): void => {
    if (latinRun.length > 0) {
      tokens.add(latinRun.toLowerCase());
      latinRun = '';
    }
    if (thaiRun.length > 0) {
      for (const token of thaiTokens(thaiRun)) {
        tokens.add(token);
      }
      thaiRun = '';
    }
  };

  for (const character of text) {
    if (isThai(character)) {
      if (latinRun.length > 0) {
        flush();
      }
      thaiRun += character;
      continue;
    }
    if (isLatin(character)) {
      if (thaiRun.length > 0) {
        flush();
      }
      latinRun += character;
      continue;
    }
    flush();
  }
  flush();

  return [...tokens];
}

/**
 * Share of the query's tokens that the document contains, in [0, 1].
 *
 * Both sides are tokenized the same way, so a Thai query matches Thai text
 * through shared n-grams and an English query matches through words.
 */
export function lexicalScore(queryTokens: readonly string[], documentTokens: readonly string[]): number {
  const query = new Set(queryTokens);
  if (query.size === 0) {
    return 0;
  }
  const document = new Set(documentTokens);
  let matched = 0;
  for (const token of query) {
    if (document.has(token)) {
      matched += 1;
    }
  }
  return matched / query.size;
}

/**
 * Documents that share at least one token with the query, best match first.
 * Ties keep the input order. An empty query ranks nothing.
 */
export function lexicalRank(query: string, documents: readonly RetrievalDocument[]): RetrievalDocument[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return [];
  }
  return documents
    .map((document, index) => ({
      document,
      index,
      score: lexicalScore(queryTokens, tokenize(document.content)),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .map((entry) => entry.document);
}
