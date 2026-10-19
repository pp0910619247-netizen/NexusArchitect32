export { verifyPlayIntegrity, getPlayIntegrityProvider } from './play-integrity';
export { verifyAppAttest } from './app-attest';
export type { IntegrityResult } from './play-integrity';
export type { AttestResult } from './app-attest';
export type { PlayIntegrityProvider } from './play-integrity';

import { Platform } from 'react-native';
import { randomHexSecret } from '../mining/chain-client';
import { verifyPlayIntegrity } from './play-integrity';
import { verifyAppAttest } from './app-attest';

/**
 * Unified device integrity verification.
 *
 * Returns `true` if the device is trusted for mining, `false` if root/jailbreak detected.
 * On verification errors (network, missing native module, etc.), logs a warning and
 * returns `true` for graceful degradation — we don't block mining due to infrastructure issues.
 *
 * Production requirements:
 * - Android: expo-play-integrity (dev build required) + PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER env
 * - iOS: expo-app-attest (dev build required) + APP_ATTEST_TEAM_ID env
 */
export async function verifyDeviceIntegrity(): Promise<boolean> {
  const nonce = randomHexSecret();
  const isAndroid = Platform.OS === 'android';

  const result = isAndroid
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