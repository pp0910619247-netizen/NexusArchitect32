import { Platform } from 'react-native';

export interface IntegrityResult {
  verdict: 'TRUSTED' | 'UNTRUSTED' | 'ERROR';
  details?: {
    deviceIntegrity?: 'MEETS_DEVICE_INTEGRITY' | 'MEETS_BASIC_INTEGRITY' | 'MEETS_STRONG_INTEGRITY';
    accountDetails?: { appLicensingVerdict: 'LICENSED' | 'UNLICENSED' | 'UNEVALUATED' };
    environmentDetails?: { appIntegrityVerdict: 'PLAY_RECOGNIZED' | 'UNRECOGNIZED_VERSION' | 'UNEVALUATED' };
  };
  error?: string;
}

export interface PlayIntegrityProvider {
  isAvailable: boolean;
  verify: (nonce: string) => Promise<IntegrityResult>;
}

export function getPlayIntegrityProvider(): PlayIntegrityProvider {
  return {
    isAvailable: Platform.OS === 'android',
    verify: verifyPlayIntegrity,
  };
}

export async function verifyPlayIntegrity(_nonce: string): Promise<IntegrityResult> {
  if (Platform.OS !== 'android') return { verdict: 'TRUSTED' };

  try {
    // Use expo-play-integrity (requires dev build / prebuild, not Expo Go)
    // import * as PlayIntegrity from 'expo-play-integrity';
    // const token = await PlayIntegrity.requestIntegrityToken({ nonce });
    // const decoded = await PlayIntegrity.decodeIntegrityToken(token);
    //
    // const deviceIntegrity = decoded.deviceIntegrity;
    // if (deviceIntegrity === 'MEETS_STRONG_INTEGRITY' || deviceIntegrity === 'MEETS_DEVICE_INTEGRITY') {
    //   return { verdict: 'TRUSTED', details: decoded };
    // }
    // return { verdict: 'UNTRUSTED', details: decoded };

    // MOCK implementation — ALWAYS returns TRUSTED; it does not inspect the device.
    // Replace with expo-play-integrity (dev build required) before setting
    // EXPO_PUBLIC_REQUIRE_DEVICE_INTEGRITY=1 in a release build.
    console.warn('[Integrity] Play Integrity: Using mock implementation (dev build required for real attestation)');

    // Simulate checking for root/jailbreak
    // In real implementation, this would come from the Play Integrity API response
    return {
      verdict: 'TRUSTED',
      details: {
        deviceIntegrity: 'MEETS_DEVICE_INTEGRITY',
        accountDetails: { appLicensingVerdict: 'LICENSED' },
        environmentDetails: { appIntegrityVerdict: 'PLAY_RECOGNIZED' }
      }
    };
  } catch (error) {
    return {
      verdict: 'ERROR',
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}