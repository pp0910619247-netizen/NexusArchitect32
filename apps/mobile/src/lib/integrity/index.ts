export { verifyPlayIntegrity, getPlayIntegrityProvider } from './play-integrity';
export { verifyAppAttest } from './app-attest';
export type { IntegrityResult } from './play-integrity';
export type { AttestResult } from './app-attest';
export type { PlayIntegrityProvider } from './play-integrity';

import { Platform } from 'react-native';

import { randomHexSecret } from '../mining/chain-client';
import { verifyAppAttest } from './app-attest';
import { verifyPlayIntegrity } from './play-integrity';

/**
 * Feature flag for real device attestation. OFF by default: only the literal
 * `'1'` enables it, so development, web, and degraded environments are never
 * blocked by a missing native module.
 */
export const REQUIRE_DEVICE_INTEGRITY_ENV = 'EXPO_PUBLIC_REQUIRE_DEVICE_INTEGRITY';

/** Whether real device attestation is required for this build. */
export function isDeviceIntegrityRequired(): boolean {
  // Static dot access is required: babel-preset-expo only inlines EXPO_PUBLIC_*
  // values into release bundles for literal member expressions.
  return process.env.EXPO_PUBLIC_REQUIRE_DEVICE_INTEGRITY === '1';
}

/**
 * Unified device integrity verification.
 *
 * Default OFF (`EXPO_PUBLIC_REQUIRE_DEVICE_INTEGRITY` unset or not `'1'`):
 * returns `true` immediately without calling any provider, so mining is never
 * gated in development or builds that do not wire the native modules yet.
 *
 * When enabled:
 * - Android → `verifyPlayIntegrity`, iOS → `verifyAppAttest` (currently MOCK
 *   implementations that always report TRUSTED — see those files).
 * - `TRUSTED` → `true`; `UNTRUSTED` (root/jailbreak) → `false` + warning.
 * - `ERROR` → `true` + warning (graceful degradation — infrastructure issues
 *   must not block mining).
 *
 * Production requirements before enabling the flag:
 * - Android: expo-play-integrity (dev build required) + PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER env
 * - iOS: expo-app-attest (dev build required) + APP_ATTEST_TEAM_ID env
 */
export async function verifyDeviceIntegrity(): Promise<boolean> {
  if (!isDeviceIntegrityRequired()) return true;

  const nonce = randomHexSecret();

  const result =
    Platform.OS === 'android'
      ? await verifyPlayIntegrity(nonce)
      : await verifyAppAttest(nonce);

  if (result.verdict === 'ERROR') {
    console.warn('[Integrity] Verification error:', result.error);
    return true; // graceful degradation — don't block mining due to env issues
  }

  const isTrusted = result.verdict === 'TRUSTED';

  if (!isTrusted) {
    console.warn('[Integrity] Device integrity check failed — root/jailbreak detected');
  }

  return isTrusted;
}
