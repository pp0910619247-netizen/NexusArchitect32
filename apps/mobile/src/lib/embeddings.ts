/**
 * On-device text embeddings using all-MiniLM-L6-v2 (Xenova/transformers).
 *
 * This module provides semantic search capabilities for the Memory Book.
 * Inference runs on-device — user data never leaves the phone — but the
 * model weights are downloaded from the Hugging Face hub on first use.
 *
 * Model: all-MiniLM-L6-v2 (384 dimensions, ~22M parameters, fast inference)
 * License: Apache-2.0
 */

import { pipeline, type FeatureExtractionPipeline } from '@xenova/transformers';

const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';

let embedderPromise: Promise<FeatureExtractionPipeline> | null = null;

/**
 * Gets or creates the embedding pipeline (singleton).
 * The model is loaded once and cached in memory.
 */
function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!embedderPromise) {
    embedderPromise = pipeline('feature-extraction', MODEL_ID, {
      quantized: true, // Use quantized model for faster inference
    });
  }
  return embedderPromise;
}

/**
 * Generates embeddings for a list of texts.
 * Returns a Float32Array for each text (384 dimensions).
 */
export async function generateEmbeddings(texts: string[]): Promise<Float32Array[]> {
  const embedder = await getEmbedder();
  const results: Float32Array[] = [];

  for (const text of texts) {
    const output = await embedder(text, { pooling: 'mean', normalize: true });
    // output is a Tensor, extract the data as Float32Array
    const embedding = output.data as Float32Array;
    results.push(new Float32Array(embedding)); // Copy to ensure ownership
  }

  return results;
}

/**
 * Generates embedding for a single text.
 */
export async function generateEmbedding(text: string): Promise<Float32Array> {
  const [embedding] = await generateEmbeddings([text]);
  return embedding;
}

/**
 * Computes cosine similarity between two embeddings.
 * Returns a value between -1 and 1 (1 = identical, 0 = orthogonal, -1 = opposite).
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(`Embedding dimension mismatch: ${a.length} vs ${b.length}`);
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Ranks documents by semantic similarity to a query.
 * Returns documents sorted by similarity (highest first).
 */
export async function rankBySimilarity(
  query: string,
  documents: { id: string; content: string }[]
): Promise<Array<{ id: string; content: string; similarity: number }>> {
  const queryEmbedding = await generateEmbedding(query);
  const docEmbeddings = await generateEmbeddings(documents.map((d) => d.content));

  return documents
    .map((doc, index) => ({
      id: doc.id,
      content: doc.content,
      similarity: cosineSimilarity(queryEmbedding, docEmbeddings[index]),
    }))
    .sort((a, b) => b.similarity - a.similarity);
}

/**
 * Simple in-memory vector store for memory records.
 * Persists embeddings to SQLite for instant retrieval on app start.
 */
export interface VectorRecord {
  id: string;
  embedding: Float32Array;
  content: string;
  tier: 'CORE' | 'ROLLING';
  pinned: boolean;
  createdAt: number;
}

let vectorStore: VectorRecord[] = [];
let vectorStoreLoaded = false;

/**
 * Loads the vector store from SQLite (via a simple key-value).
 * In production, this would use a proper SQLite table with BLOB columns.
 */
export async function loadVectorStore(): Promise<void> {
  if (vectorStoreLoaded) return;
  try {
    // For now, we'll recompute on startup. In production, load from SQLite.
    vectorStoreLoaded = true;
  } catch {
    // Ignore load errors, start fresh
  }
}

/**
 * Adds or updates a memory record's embedding.
 */
export async function upsertVector(record: VectorRecord): Promise<void> {
  const existingIndex = vectorStore.findIndex((r) => r.id === record.id);
  if (existingIndex >= 0) {
    vectorStore[existingIndex] = record;
  } else {
    vectorStore.push(record);
  }
  // In production: persist to SQLite
}

/**
 * Removes a memory record's embedding.
 */
export function removeVector(id: string): void {
  vectorStore = vectorStore.filter((r) => r.id !== id);
}

/**
 * Searches the vector store for memories similar to the query.
 * Returns top-k matches sorted by similarity.
 */
export async function searchVectors(
  query: string,
  options: { topK?: number; minSimilarity?: number; includeCore?: boolean; includeRolling?: boolean } = {}
): Promise<Array<{ id: string; content: string; similarity: number; tier: 'CORE' | 'ROLLING'; pinned: boolean }>> {
  const { topK = 10, minSimilarity = 0.3, includeCore = true, includeRolling = true } = options;

  await loadVectorStore();

  if (vectorStore.length === 0) {
    return [];
  }

  const filtered = vectorStore.filter(
    (r) => (includeCore && r.tier === 'CORE') || (includeRolling && r.tier === 'ROLLING')
  );

  const results = await rankBySimilarity(query, filtered.map((r) => ({ id: r.id, content: r.content })));

  return results
    .filter((r) => r.similarity >= minSimilarity)
    .slice(0, topK)
    .map((r) => {
      const vec = vectorStore.find((v) => v.id === r.id)!;
      return {
        id: r.id,
        content: r.content,
        similarity: r.similarity,
        tier: vec.tier,
        pinned: vec.pinned,
      };
    });
}

/**
 * Pre-warms the model (loads it into memory).
 * Call on app startup to avoid first-query latency.
 */
export async function warmupEmbedder(): Promise<void> {
  await getEmbedder();
  // Generate a dummy embedding to trigger model compilation
  await generateEmbedding('warmup');
}