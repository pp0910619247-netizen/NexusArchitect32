import { secureGet, secureSet } from '../secure-item';

/**
 * Best-effort local log of answer commitments.
 *
 * The node returns a commitment hash that ties our (blind) answer to the
 * block. Keeping it next to the blinding secret lets the user prove later
 * that an answer predates the reveal. Everything stays on-device
 * (AGENTS.md §6) — the secret must never leave the phone.
 */

export const COMMITMENTS_STORAGE_KEY = 'nexus_answer_commitments';

/** How many recent commitments are kept (oldest dropped first). */
export const MAX_STORED_COMMITMENTS = 100;

export interface StoredCommitment {
  readonly blockHeight: number;
  readonly choice: number;
  readonly secret: string;
  readonly commitmentHash: string | null;
  /** Epoch milliseconds when the node accepted the answer. */
  readonly at: number;
}

/** Appends one commitment; never throws (mining must not depend on storage). */
export async function appendCommitment(entry: StoredCommitment): Promise<void> {
  try {
    const raw = await secureGet(COMMITMENTS_STORAGE_KEY);
    let list: StoredCommitment[] = [];
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          list = parsed as StoredCommitment[];
        }
      } catch {
        // Corrupted value — start a fresh list.
      }
    }
    const next = [...list, entry].slice(-MAX_STORED_COMMITMENTS);
    await secureSet(COMMITMENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Best effort only: a storage failure must never block mining.
  }
}

/** Reads the stored commitments (newest last); `[]` when none/corrupted. */
export async function readCommitments(): Promise<StoredCommitment[]> {
  try {
    const raw = await secureGet(COMMITMENTS_STORAGE_KEY);
    if (raw === null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredCommitment[]) : [];
  } catch {
    return [];
  }
}
