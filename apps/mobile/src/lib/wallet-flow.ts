/**
 * Wallet save flow (AGENTS.md §6): a saved address is permanent and may only
 * be replaced after two explicit confirmations.
 *
 * Pure decision helper so the two-step confirmation rule is unit-testable.
 */
import { isValidEip55, normalizeAddress } from './eip55';

/** Settings key that stores the user's miner wallet address (see `db.ts`). */
export const WALLET_SETTING_KEY = 'wallet_address';

export type WalletSaveStep =
  /** Write directly: nothing saved yet, or the value is unchanged. */
  | 'write'
  /** First of two required overwrite confirmations. */
  | 'confirm1';

/**
 * @param current - The permanently stored address, or `null` when none.
 * @param next - The canonical (EIP-55 normalized) address the user entered.
 */
export function nextWalletSaveStep(current: string | null, next: string): WalletSaveStep {
  if (current === null) {
    return 'write';
  }
  if (current.toLowerCase() === next.toLowerCase()) {
    return 'write';
  }
  return 'confirm1';
}

export type WalletConfirmResolution =
  /** The final confirmation must not write: the value is not a valid address. */
  | { readonly kind: 'invalid' }
  /** The final confirmation writes this canonical checksummed address. */
  | { readonly kind: 'write'; readonly canonical: string };

/**
 * Resolves the second overwrite confirmation. Re-validates instead of trusting
 * earlier steps, so an invalid value can never reach `normalizeAddress` (which
 * throws) or storage. An empty draft keeps the currently stored address.
 *
 * @param draft - Current text input.
 * @param current - The permanently stored address, or `null` when none.
 */
export function resolveConfirmedWallet(draft: string, current: string | null): WalletConfirmResolution {
  const candidate = draft.trim().length > 0 ? draft.trim() : (current ?? '');
  if (!isValidEip55(candidate)) {
    return { kind: 'invalid' };
  }
  return { kind: 'write', canonical: normalizeAddress(candidate) };
}
