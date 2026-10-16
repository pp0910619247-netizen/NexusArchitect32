/** One item with the score it was selected by. */
export interface ScoredItem<T> {
  readonly item: T;
  readonly score: number;
}

/** The minimum a document needs before it can be ranked. */
export interface RetrievalDocument {
  readonly id: string;
  readonly content: string;
}

/**
 * Anything that can turn text into vectors on the device.
 *
 * `embed` receives every text at once so an adapter can batch them, and returns
 * one entry per input in the same order. An entry may be `null` when that text
 * could not be embedded — callers skip it rather than guessing a vector.
 */
export interface TextEmbedder {
  /** Stable id of the model, e.g. `paraphrase-multilingual-MiniLM-L12-v2`. */
  readonly id: string;
  /** Vector length the model produces (384 for the MiniLM/E5 family). */
  readonly dimension: number;
  embed(texts: readonly string[]): Promise<readonly (Float32Array | null)[]>;
}
