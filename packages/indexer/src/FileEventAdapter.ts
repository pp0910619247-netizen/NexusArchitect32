import type {
  EventAdapter,
  HexAddress,
  HexHash,
  IndexedBlock,
  IndexedProposal,
  QuizExplorerBlock,
} from './types.js';
import { sign, getPublicKey, verify } from '@noble/ed25519';

/**
 * Ed25519 signing and verification for FileEventSnapshot.
 * Private key: 32 bytes (64 hex chars) from SNAPSHOT_SIGNING_KEY env var.
 * Public key: 32 bytes (64 hex chars) from NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY env var.
 */

/** Signed snapshot includes Ed25519 signature and metadata. */
export interface FileEventSnapshot {
  readonly latestBlockHeight: number;
  readonly impactTreasuryWei: string;
  readonly blocks: Record<string, Omit<IndexedBlock, 'height'>>;
  readonly proposals: readonly IndexedProposal[];
  /** Sealed quiz-chain blocks from the node bridge (chain:export). */
  readonly quizBlocks?: readonly QuizExplorerBlock[];
  /** Hex-encoded Ed25519 signature of the canonical JSON (excluding signature fields). */
  readonly signature?: string;
  /** Unix timestamp when the snapshot was signed. */
  readonly signedAt?: number;
  /** Hex-encoded Ed25519 public key used for verification (must match NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY). */
  readonly publicKey?: string;
}

/** Canonical JSON for signing: excludes signature, signedAt, publicKey fields. */
function canonicalSnapshot(snapshot: Omit<FileEventSnapshot, 'signature' | 'signedAt' | 'publicKey'>): string {
  return JSON.stringify({
    latestBlockHeight: snapshot.latestBlockHeight,
    impactTreasuryWei: snapshot.impactTreasuryWei,
    blocks: snapshot.blocks,
    proposals: snapshot.proposals,
    quizBlocks: snapshot.quizBlocks,
  });
}

/**
 * Signs a snapshot with the private key from SNAPSHOT_SIGNING_KEY env var.
 * Returns the signed snapshot with signature, signedAt, and publicKey fields.
 * Throws if the signing key is not configured.
 */
export async function signSnapshot(snapshot: Omit<FileEventSnapshot, 'signature' | 'signedAt' | 'publicKey'>): Promise<FileEventSnapshot> {
  const privateKeyHex = process.env.SNAPSHOT_SIGNING_KEY;
  if (!privateKeyHex || privateKeyHex.length !== 64) {
    throw new Error('SNAPSHOT_SIGNING_KEY must be a 64-character hex string (32 bytes)');
  }
  const privateKey = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    privateKey[i] = parseInt(privateKeyHex.slice(i * 2, i * 2 + 2), 16);
  }

  const message = new TextEncoder().encode(canonicalSnapshot(snapshot));
  const signature = await sign(message, privateKey);
  const signatureHex = Array.from(signature, (b) => b.toString(16).padStart(2, '0')).join('');
  const publicKey = await getPublicKey(privateKey);
  const publicKeyHex = Array.from(publicKey, (b) => b.toString(16).padStart(2, '0')).join('');

  return {
    ...snapshot,
    signature: signatureHex,
    signedAt: Date.now(),
    publicKey: publicKeyHex,
  };
}

/**
 * Verifies a snapshot's Ed25519 signature against the expected public key.
 * Returns the verified snapshot (without signature fields) or throws on failure.
 */
export async function verifySnapshot(snapshot: FileEventSnapshot): Promise<Omit<FileEventSnapshot, 'signature' | 'signedAt' | 'publicKey'>> {
  const expectedPublicKeyHex = process.env.NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY;
  if (!expectedPublicKeyHex || expectedPublicKeyHex.length !== 64) {
    throw new Error('NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY must be a 64-character hex string (32 bytes)');
  }
  if (!snapshot.signature || !snapshot.publicKey || !snapshot.signedAt) {
    throw new Error('Snapshot is missing signature, publicKey, or signedAt');
  }
  if (snapshot.publicKey !== expectedPublicKeyHex) {
    throw new Error(`Snapshot public key mismatch: expected ${expectedPublicKeyHex}, got ${snapshot.publicKey}`);
  }

  const publicKey = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    publicKey[i] = parseInt(expectedPublicKeyHex.slice(i * 2, i * 2 + 2), 16);
  }

  const signature = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    signature[i] = parseInt(snapshot.signature.slice(i * 2, i * 2 + 2), 16);
  }

  const { signature: _sig, signedAt: _at, publicKey: _pk, ...unsigned } = snapshot;
  const message = new TextEncoder().encode(canonicalSnapshot(unsigned));

  const valid = await verify(signature, message, publicKey);
  if (!valid) {
    throw new Error('Snapshot signature verification failed');
  }

  return unsigned;
}

export class FileEventAdapter implements EventAdapter {
  constructor(private readonly read: () => Promise<FileEventSnapshot>) {}
  private async load() { return this.read(); }
  async getLatestBlockHeight() { return (await this.load()).latestBlockHeight; }
  async getBlock(height: number) { const item = (await this.load()).blocks[String(height)]; return item ? { ...item, height } : undefined; }
  async getAddressHistory(address: HexAddress) { const snapshot = await this.load(); return Promise.all(Object.entries(snapshot.blocks).flatMap(([height, block]) => block.miners.filter((share) => share.address === address).map((share) => ({ block: { ...block, height: Number(height) }, share, isWinner: block.winner === address })))); }
  async search(query: string) { const snapshot = await this.load(); if (/^\d+$/.test(query)) { const height = Number(query); if (snapshot.blocks[String(height)] || (snapshot.quizBlocks ?? []).some((block) => block.height === height)) return { kind: 'block' as const, height }; } if (/^0x[0-9a-fA-F]{40}$/.test(query)) return { kind: 'address' as const, address: query as HexAddress }; if (/^0x[0-9a-fA-F]{64}$/.test(query)) return { kind: 'transaction' as const, hash: query as HexHash }; return undefined; }
  async getImpactTreasuryBalance() { return BigInt((await this.load()).impactTreasuryWei); }
  async getProposals() { return (await this.load()).proposals; }
  /** Quiz-chain blocks exported by the node bridge (empty when absent). */
  async getQuizBlocks(): Promise<readonly QuizExplorerBlock[]> { return (await this.load()).quizBlocks ?? []; }
  /** One quiz-chain block by height (undefined when absent). */
  async getQuizBlock(height: number): Promise<QuizExplorerBlock | undefined> { return (await this.getQuizBlocks()).find((block) => block.height === height); }
}
export const EMPTY_EVENT_SNAPSHOT: FileEventSnapshot = { latestBlockHeight: 0, impactTreasuryWei: '0', blocks: {}, proposals: [], quizBlocks: [] };
